import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';
import { randomUUID, randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { questions, Question } from './questions';
import { characters } from './characters';

type Player = { id: string; name: string; secret: string; socketId: string | null; health: number; characterId: string | null; streak: number; reconnectDeadline?: number; reconnectTimer?: ReturnType<typeof setTimeout> };
type Config = { questionMs?: number; feedbackMs?: number; matchMs?: number; damage?: number; reconnectMs?: number; rematchMs?: number };

export function createGameServer(options: Config = {}) {
  const app = express(), httpServer = createServer(app), io = new Server(httpServer);
  const questionMs = options.questionMs ?? 10_000, feedbackMs = options.feedbackMs ?? 1_500;
  const matchMs = options.matchMs ?? 180_000, damage = options.damage ?? 10;
  const reconnectMs = options.reconnectMs ?? 10_000, rematchMs = options.rematchMs ?? 15_000;
  const players = new Map<string, Player>();
  const rounds = new Map<string, { token: string; question: Question; deadline: number; timer: ReturnType<typeof setTimeout> }>();
  const scheduled = new Map<string, ReturnType<typeof setTimeout>>();
  const positions = new Map<string, number>();
  const votes = new Set<string>();
  let phase: 'waiting' | 'playing' | 'finished' = 'waiting';
  let stageUrl: string | null = null;
  let matchDeadline = 0, generation = 0;
  let matchTimer: ReturnType<typeof setTimeout> | undefined, rematchTimer: ReturnType<typeof setTimeout> | undefined;
  app.use(express.static(path.resolve(process.cwd(), 'public')));
  app.use('/assets', express.static(path.resolve(process.cwd(), 'imagenes')));
  app.get('/api/characters', (_req, res) => res.json(characters));
  const publicPlayers = () => [...players.values()].map(({ id, name, health, socketId, characterId, streak }) => ({ id, name, health, characterId, streak, connected: socketId !== null }));
  const publishPlayers = () => io.emit('players', publicPlayers());
  const broadcast = (event: string, data?: unknown) => { for (const p of players.values()) if (p.socketId) io.to(p.socketId).emit(event, data); };
  const send = (id: string, event: string, data?: unknown) => { const socketId = players.get(id)?.socketId; if (socketId) io.to(socketId).emit(event, data); };
  const findSocket = (socketId: string) => [...players.values()].find((p) => p.socketId === socketId);
  const clearQuestions = () => { generation++; for (const r of rounds.values()) clearTimeout(r.timer); for (const t of scheduled.values()) clearTimeout(t); rounds.clear(); scheduled.clear(); };
  const closeSession = (reason: string) => {
    clearQuestions(); clearTimeout(matchTimer); clearTimeout(rematchTimer);
    for (const p of players.values()) clearTimeout(p.reconnectTimer);
    broadcast('session:closed', { reason });
    players.clear(); positions.clear(); votes.clear(); phase = 'waiting'; publishPlayers();
  };
  const finishMatch = (reason: 'ko' | 'time' | 'abandon', forcedWinner?: string | null) => {
    if (phase !== 'playing') return;
    const score = publicPlayers();
    const winnerId = reason === 'abandon' ? forcedWinner ?? null : score[0].health === score[1].health ? null : score.reduce((a, b) => a.health > b.health ? a : b).id;
    clearTimeout(matchTimer); clearQuestions();
    for (const p of players.values()) { clearTimeout(p.reconnectTimer); p.reconnectTimer = undefined; }
    phase = 'finished'; votes.clear();
    broadcast('match:finished', { reason, winnerId, players: score, rematchMs });
    rematchTimer = setTimeout(() => closeSession('El tiempo para la revancha terminó. Vuelve al menú.'), rematchMs);
  };
  const sendQuestion = (id: string, session: number) => {
    if (phase !== 'playing' || generation !== session || [...players.values()].some((p) => !p.socketId)) return;
    if (performance.now() >= matchDeadline) return finishMatch('time');
    const player = players.get(id); if (!player?.socketId) return;
    const index = positions.get(id) ?? 0, question = questions[index % questions.length];
    positions.set(id, index + 1);
    const token = randomUUID(), deadline = performance.now() + questionMs;
    const timer = setTimeout(() => finishQuestion(id, token, null), questionMs);
    rounds.set(id, { token, question, deadline, timer });
    send(id, 'quiz:question', { token, text: question.text, category: question.category, options: question.options, durationMs: questionMs });
  };
  const startMatch = () => {
    if (players.size !== 2 || [...players.values()].some((p) => !p.socketId || !p.characterId)) return;
    clearTimeout(rematchTimer); clearQuestions(); positions.clear(); votes.clear();
    for (const p of players.values()) { p.health = 100; p.streak = 0; }
    const arenaOwners = [...players.values()];
    const owner = arenaOwners[Math.floor(Math.random() * arenaOwners.length)];
    stageUrl = characters.find((character) => character.id === owner.characterId)!.stageUrl;
    phase = 'playing'; matchDeadline = performance.now() + matchMs;
    matchTimer = setTimeout(() => finishMatch('time'), matchMs);
    broadcast('match:started', { durationMs: matchMs, players: publicPlayers(), stageUrl });
    const ids = [...players.keys()]; positions.set(ids[0], 0); positions.set(ids[1], 1);
    ids.forEach((id) => sendQuestion(id, generation));
  };
  const finishQuestion = (id: string, token: string, answer: unknown) => {
    const round = rounds.get(id);
    if (phase !== 'playing' || !round || round.token !== token) return;
    if (performance.now() >= matchDeadline) return finishMatch('time');
    clearTimeout(round.timer); rounds.delete(id);
    const timedOut = answer === null || performance.now() >= round.deadline;
    const correct = !timedOut && answer === round.question.correctIndex;
    const attacker = players.get(id);
    if (!attacker) return;
    attacker.streak = correct ? attacker.streak + 1 : 0;
    send(id, 'quiz:result', { token, outcome: timedOut ? 'timeout' : correct ? 'correct' : 'incorrect', correctAnswer: round.question.options[round.question.correctIndex] });
    if (correct) {
      const opponent = [...players.values()].find((p) => p.id !== id);
      if (opponent) {
        const specialist = characters.find((character) => character.id === attacker.characterId)?.category === round.question.category;
        const attackDamage = damage + (specialist ? 2 : 0);
        const healing = attacker.streak % 3 === 0 ? Math.min(5, 100 - attacker.health) : 0;
        attacker.health += healing;
        opponent.health = Math.max(0, opponent.health - attackDamage);
        broadcast('match:health', { players: publicPlayers(), attackerId: id, damage: attackDamage, specialist, healing });
        if (opponent.health === 0) return finishMatch('ko');
      }
    } else broadcast('match:health', { players: publicPlayers(), attackerId: id, damage: 0, specialist: false, healing: 0 });
    const session = generation;
    scheduled.set(id, setTimeout(() => { scheduled.delete(id); sendQuestion(id, session); }, feedbackMs));
  };
  io.on('connection', (socket) => {
    socket.on('join', (rawName: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      if (findSocket(socket.id)) return ack({ ok: false, error: 'Ya estás en la sala.' });
      if (typeof rawName !== 'string') return ack({ ok: false, error: 'Escribe un nombre válido.' });
      const name = rawName.trim().replace(/\s+/g, ' ');
      if (name.length < 2 || name.length > 20 || /[\u0000-\u001f\u007f]/.test(name)) return ack({ ok: false, error: 'El nombre debe tener entre 2 y 20 caracteres.' });
      if (players.size >= 2 || phase !== 'waiting') return ack({ ok: false, error: 'La sala está completa.' });
      if ([...players.values()].some((p) => p.name.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'))) return ack({ ok: false, error: 'Ese nombre ya está en uso.' });
      const player: Player = { id: randomUUID(), name, secret: randomBytes(32).toString('hex'), socketId: socket.id, health: 100, characterId: null, streak: 0 };
      players.set(player.id, player); ack({ ok: true, id: player.id, secret: player.secret }); publishPlayers();
    });
    socket.on('character:select', (characterId: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      const p = findSocket(socket.id);
      if (!p || phase !== 'waiting' || p.characterId) return ack({ ok: false, error: 'No puedes cambiar de personaje ahora.' });
      if (typeof characterId !== 'string' || !characters.some((character) => character.id === characterId)) return ack({ ok: false, error: 'Selecciona un personaje válido.' });
      p.characterId = characterId; ack({ ok: true }); publishPlayers();
      if (players.size === 2 && [...players.values()].every((player) => player.characterId)) startMatch();
    });
    socket.on('session:resume', (secret: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      if (typeof secret !== 'string' || findSocket(socket.id)) return ack({ ok: false });
      const p = [...players.values()].find((item) => item.secret === secret);
      if (!p || p.socketId || phase !== 'playing' || !p.reconnectDeadline || performance.now() >= p.reconnectDeadline || performance.now() >= matchDeadline) return ack({ ok: false });
      clearTimeout(p.reconnectTimer); p.reconnectTimer = undefined; p.reconnectDeadline = undefined; p.socketId = socket.id;
      ack({ ok: true, id: p.id }); publishPlayers();
      if ([...players.values()].every((item) => item.socketId)) {
        broadcast('match:resumed', { durationMs: Math.max(0, matchDeadline - performance.now()), players: publicPlayers(), stageUrl });
        for (const id of players.keys()) sendQuestion(id, generation);
      } else send(p.id, 'match:paused', { message: 'Esperando a que vuelva el otro jugador.' });
    });
    socket.on('quiz:answer', (data: unknown) => {
      const p = findSocket(socket.id); if (!p || !data || typeof data !== 'object') return;
      const { token, index } = data as { token?: unknown; index?: unknown };
      if (typeof token !== 'string' || !Number.isInteger(index) || (index as number) < 0 || (index as number) > 3) return;
      finishQuestion(p.id, token, index);
    });
    socket.on('rematch:accept', (ack: unknown) => {
      if (typeof ack !== 'function') return;
      const p = findSocket(socket.id);
      if (!p || phase !== 'finished') return ack({ ok: false });
      votes.add(p.id); ack({ ok: true }); broadcast('rematch:status', { accepted: [...votes] });
      if (votes.size === 2 && [...players.values()].every((item) => item.socketId)) startMatch();
    });
    socket.on('rematch:decline', () => { if (phase === 'finished' && findSocket(socket.id)) closeSession('La revancha no ha sido aceptada.'); });
    socket.on('disconnect', () => {
      const p = findSocket(socket.id); if (!p) return;
      p.socketId = null;
      if (phase === 'waiting') { players.delete(p.id); publishPlayers(); return; }
      if (phase === 'finished') { closeSession('Un jugador ha salido. La revancha se ha cancelado.'); return; }
      clearQuestions(); publishPlayers();
      p.reconnectDeadline = performance.now() + reconnectMs;
      broadcast('match:paused', { message: `${p.name} se ha desconectado. Esperando hasta ${Math.ceil(reconnectMs / 1000)} segundos.` });
      p.reconnectTimer = setTimeout(() => {
        if (phase !== 'playing' || p.socketId) return;
        const opponent = [...players.values()].find((item) => item.id !== p.id && item.socketId);
        finishMatch('abandon', opponent?.id ?? null);
        if (!opponent) closeSession('Ambos jugadores se han desconectado.');
      }, reconnectMs);
    });
  });
  return { httpServer, io };
}
if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createGameServer().httpServer.listen(port, () => console.log(`Trivia Fighter: http://localhost:${port}`));
}
