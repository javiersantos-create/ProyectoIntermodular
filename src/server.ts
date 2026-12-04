import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';
import { randomUUID, randomBytes, randomInt } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { questions, Question } from './questions';
import { characters } from './characters';

type Powerup = 'shield' | 'lifesteal' | 'fog';
type Player = { id: string; name: string; secret: string; socketId: string | null; health: number; characterId: string | null; streak: number; difficulty: number; categoryOrder: string[]; lastQuestionId: string | null; inventory: Powerup[]; shield: boolean; lifesteal: boolean; fogUntil: number; completed: Set<string>; specialtyCorrect: number; ultimateUsed: boolean; reconnectDeadline?: number; reconnectTimer?: ReturnType<typeof setTimeout> };
type Config = { questionMs?: number; feedbackMs?: number; matchMs?: number; damage?: number; reconnectMs?: number; rematchMs?: number; drawPowerups?: () => Powerup[]; orderCategories?: (categories: string[]) => string[]; orderAnswers?: (answers: string[]) => string[] };

function drawPowerups(): Powerup[] {
  const pool: Powerup[] = ['shield', 'lifesteal', 'fog'];
  const first = pool.splice(randomInt(pool.length), 1)[0];
  return [first, pool[randomInt(pool.length)]];
}

function shuffleCategories(categories: string[]): string[] {
  const shuffled = [...categories];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function createGameServer(options: Config = {}) {
  const app = express(), httpServer = createServer(app), io = new Server(httpServer);
  const questionMs = options.questionMs ?? 10_000, feedbackMs = options.feedbackMs ?? 1_500;
  const matchMs = options.matchMs ?? 180_000, damage = options.damage ?? 10;
  const reconnectMs = options.reconnectMs ?? 10_000, rematchMs = options.rematchMs ?? 15_000;
  const players = new Map<string, Player>();
  const rounds = new Map<string, { token: string; question: Question; correctIndex: number; deadline: number; timer: ReturnType<typeof setTimeout> }>();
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
  const sendPrivate = (p: Player) => send(p.id, 'game:private', {
    inventory: [...p.inventory], shield: p.shield, lifesteal: p.lifesteal,
    fogRemainingMs: Math.max(0, p.fogUntil - performance.now()),
    completed: [...p.completed], specialtyCorrect: p.specialtyCorrect,
    difficulty: p.difficulty,
    specialty: characters.find((c) => c.id === p.characterId)?.category ?? '',
    ultimateReady: p.completed.size === 7 && p.specialtyCorrect === 2 && !p.ultimateUsed,
    ultimateUsed: p.ultimateUsed,
  });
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
    const index = positions.get(id) ?? 0;
    const specialty = characters.find((c) => c.id === player.characterId)!.category;
    const inFinalStage = player.completed.size === 7 && player.specialtyCorrect < 2;
    const selectedCategory = inFinalStage ? specialty : player.categoryOrder[index % player.categoryOrder.length];
    const pool = questions.filter((q) => q.category === selectedCategory && q.difficulty === player.difficulty);
    if (!pool.length) return closeSession('El banco de preguntas está incompleto para este nivel y categoría.');
    const alternatives = pool.filter((q) => q.id !== player.lastQuestionId);
    const eligible = alternatives.length ? alternatives : pool;
    const question = eligible[randomInt(eligible.length)];
    player.lastQuestionId = question.id;
    const answers = (options.orderAnswers ?? shuffleCategories)(question.options);
    const correctIndex = answers.indexOf(question.options[question.correctIndex]);
    positions.set(id, index + 1);
    const token = randomUUID(), deadline = performance.now() + questionMs;
    const timer = setTimeout(() => finishQuestion(id, token, null), questionMs);
    rounds.set(id, { token, question, correctIndex, deadline, timer });
    send(id, 'quiz:question', { token, text: question.text, category: question.category, difficulty: question.difficulty, options: answers, durationMs: questionMs });
  };
  const startMatch = () => {
    if (players.size !== 2 || [...players.values()].some((p) => !p.socketId || !p.characterId)) return;
    clearTimeout(rematchTimer); clearQuestions(); positions.clear(); votes.clear();
    const categoryNames = [...new Set(questions.map((question) => question.category))];
    let firstCategory: string | undefined;
    for (const p of players.values()) {
      p.health = 100; p.streak = 0; p.inventory = (options.drawPowerups ?? drawPowerups)();
      p.difficulty = 1; p.lastQuestionId = null;
      p.categoryOrder = (options.orderCategories ?? shuffleCategories)(categoryNames);
      if (p.categoryOrder[0] === firstCategory) p.categoryOrder.push(p.categoryOrder.shift()!);
      firstCategory = p.categoryOrder[0];
      p.shield = false; p.lifesteal = false; p.fogUntil = 0;
      p.completed.clear(); p.specialtyCorrect = 0; p.ultimateUsed = false;
    }
    const arenaOwners = [...players.values()];
    const owner = arenaOwners[Math.floor(Math.random() * arenaOwners.length)];
    stageUrl = characters.find((character) => character.id === owner.characterId)!.stageUrl;
    phase = 'playing'; matchDeadline = performance.now() + matchMs;
    matchTimer = setTimeout(() => finishMatch('time'), matchMs);
    broadcast('match:started', { durationMs: matchMs, players: publicPlayers(), stageUrl });
    for (const p of players.values()) sendPrivate(p);
    const ids = [...players.keys()]; positions.set(ids[0], 0); positions.set(ids[1], 0);
    ids.forEach((id) => sendQuestion(id, generation));
  };
  const finishQuestion = (id: string, token: string, answer: unknown) => {
    const round = rounds.get(id);
    if (phase !== 'playing' || !round || round.token !== token) return;
    if (performance.now() >= matchDeadline) return finishMatch('time');
    clearTimeout(round.timer); rounds.delete(id);
    const timedOut = answer === null || performance.now() >= round.deadline;
    const correct = !timedOut && answer === round.correctIndex;
    const attacker = players.get(id);
    if (!attacker) return;
    attacker.streak = correct ? attacker.streak + 1 : 0;
    attacker.difficulty = Math.max(1, Math.min(5, attacker.difficulty + (correct ? 1 : -1)));
    if (correct) {
      const specialty = characters.find((c) => c.id === attacker.characterId)!.category;
      if (attacker.completed.size < 7 && round.question.category !== specialty) attacker.completed.add(round.question.category);
      else if (attacker.completed.size === 7 && round.question.category === specialty && attacker.specialtyCorrect < 2) attacker.specialtyCorrect++;
    }
    send(id, 'quiz:result', { token, outcome: timedOut ? 'timeout' : correct ? 'correct' : 'incorrect', correctAnswer: round.question.options[round.question.correctIndex] });
    if (correct) {
      const opponent = [...players.values()].find((p) => p.id !== id);
      if (opponent) {
        const specialist = characters.find((character) => character.id === attacker.characterId)?.category === round.question.category;
        const blocked = opponent.shield;
        if (blocked) opponent.shield = false;
        const attackDamage = blocked ? 0 : damage + (specialist ? 2 : 0);
        const requestedHealing = (attacker.streak % 3 === 0 ? 5 : 0) + (attacker.lifesteal ? 10 : 0);
        attacker.lifesteal = false;
        const healing = Math.min(requestedHealing, 100 - attacker.health);
        attacker.health += healing;
        opponent.health = Math.max(0, opponent.health - attackDamage);
        broadcast('match:health', { players: publicPlayers(), attackerId: id, damage: attackDamage, specialist, healing, blocked });
        sendPrivate(attacker); sendPrivate(opponent);
        if (opponent.health === 0) return finishMatch('ko');
      }
    } else { broadcast('match:health', { players: publicPlayers(), attackerId: id, damage: 0, specialist: false, healing: 0 }); sendPrivate(attacker); }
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
      const player: Player = { id: randomUUID(), name, secret: randomBytes(32).toString('hex'), socketId: socket.id, health: 100, characterId: null, streak: 0, difficulty: 1, categoryOrder: [], lastQuestionId: null, inventory: [], shield: false, lifesteal: false, fogUntil: 0, completed: new Set(), specialtyCorrect: 0, ultimateUsed: false };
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
        for (const player of players.values()) sendPrivate(player);
        for (const id of players.keys()) sendQuestion(id, generation);
      } else send(p.id, 'match:paused', { message: 'Esperando a que vuelva el otro jugador.' });
    });
    socket.on('quiz:answer', (data: unknown) => {
      const p = findSocket(socket.id); if (!p || !data || typeof data !== 'object') return;
      const { token, index } = data as { token?: unknown; index?: unknown };
      if (typeof token !== 'string' || !Number.isInteger(index) || (index as number) < 0 || (index as number) > 3) return;
      finishQuestion(p.id, token, index);
    });
    socket.on('powerup:use', (kind: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      const p = findSocket(socket.id);
      if (!p || phase !== 'playing' || [...players.values()].some((item) => !item.socketId)) return ack({ ok: false, error: 'No puedes usar comodines ahora.' });
      if (performance.now() >= matchDeadline) { finishMatch('time'); return ack({ ok: false, error: 'El combate ha terminado.' }); }
      if (kind !== 'shield' && kind !== 'lifesteal' && kind !== 'fog') return ack({ ok: false, error: 'Comodín desconocido.' });
      const index = p.inventory.indexOf(kind);
      if (index < 0) return ack({ ok: false, error: 'No dispones de este comodín.' });
      const opponent = [...players.values()].find((item) => item.id !== p.id)!;
      p.inventory.splice(index, 1);
      if (kind === 'shield') p.shield = true;
      if (kind === 'lifesteal') p.lifesteal = true;
      if (kind === 'fog') { opponent.fogUntil = performance.now() + 2000; sendPrivate(opponent); }
      ack({ ok: true }); sendPrivate(p);
      broadcast('game:effect', { playerId: p.id, kind });
    });
    socket.on('ultimate:use', (ack: unknown) => {
      if (typeof ack !== 'function') return;
      const p = findSocket(socket.id);
      if (!p || phase !== 'playing' || [...players.values()].some((item) => !item.socketId)) return ack({ ok: false, error: 'No puedes usar el especial ahora.' });
      if (performance.now() >= matchDeadline) { finishMatch('time'); return ack({ ok: false, error: 'El combate ha terminado.' }); }
      if (p.ultimateUsed || p.completed.size !== 7 || p.specialtyCorrect !== 2) return ack({ ok: false, error: 'El especial aún no está listo.' });
      const opponent = [...players.values()].find((item) => item.id !== p.id)!;
      p.ultimateUsed = true;
      const blocked = opponent.shield; opponent.shield = false;
      const attackDamage = blocked ? 0 : 25;
      opponent.health = Math.max(0, opponent.health - attackDamage);
      ack({ ok: true }); sendPrivate(p); sendPrivate(opponent);
      broadcast('match:health', { players: publicPlayers(), attackerId: p.id, damage: attackDamage, specialist: false, healing: 0, blocked, ultimate: true });
      if (opponent.health === 0) finishMatch('ko');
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
