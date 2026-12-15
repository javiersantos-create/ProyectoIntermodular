import express from 'express';
import { createServer } from 'node:http';
import { Server, Socket } from 'socket.io';
import path from 'node:path';
import { randomUUID, randomBytes, randomInt } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { questions as seedQuestions, Question } from './questions';
import { QuestionStore } from './question-store';
import { selectQuestion } from './question-selection';
import { Warmup } from './warmup';
import { characters } from './characters';
import { AccountStore } from './accounts';
import { installAuth, readSessionCookie, readGuestCookie } from './auth';
import { createEmailDelivery, type EmailDelivery } from './email-delivery';
import { mkdirSync } from 'node:fs';

type Powerup = 'shield' | 'lifesteal' | 'fog';
type BotLevel = 'easy' | 'normal' | 'hard';
type MatchStats = { correct: number; incorrect: number; timeout: number; bestStreak: number; damageDealt: number };
const emptyStats = (): MatchStats => ({ correct: 0, incorrect: 0, timeout: 0, bestStreak: 0, damageDealt: 0 });
type Player = { id: string; name: string; secret: string; accountId: string | null; guestToken: string | null; socketId: string | null; botLevel: BotLevel | null; health: number; characterId: string | null; streak: number; stats: MatchStats; difficulty: number; categoryOrder: string[]; lastQuestionId: string | null; usedQuestions: Set<string>; inventory: Powerup[]; shield: boolean; lifesteal: boolean; fogUntil: number; completed: Set<string>; specialtyCorrect: number; ultimateUsed: boolean; reconnectDeadline?: number; reconnectTimer?: ReturnType<typeof setTimeout> };
type Config = { emailDelivery?: EmailDelivery; trustLoopbackProxy?: boolean; accountDbPath?: string; questionDbPath?: string; enforceGuestTrial?: boolean; questionMs?: number; feedbackMs?: number; matchMs?: number; damage?: number; reconnectMs?: number; rematchMs?: number; offerMs?: number; botDelayMs?: number; botAccuracy?: number; drawPowerups?: () => Powerup[]; orderCategories?: (categories: string[]) => string[]; orderAnswers?: (answers: string[]) => string[] };
type Handler = (...args: any[]) => void;
type RoomKind = 'public' | 'private' | 'bot';
type Room = { kind: RoomKind; code: string | null; canJoin: () => boolean; isEmpty: () => boolean; dispose: () => void; attach: (socket: Socket) => { join: Handler; resume: Handler; detach: () => void } };

const botLevels: Record<BotLevel, { label: string; accuracy: number; minDelay: number; maxDelay: number }> = {
  easy: { label: 'Fácil', accuracy: 45, minDelay: 5500, maxDelay: 8000 },
  normal: { label: 'Normal', accuracy: 65, minDelay: 3500, maxDelay: 6500 },
  hard: { label: 'Difícil', accuracy: 82, minDelay: 2200, maxDelay: 4500 },
};
const isBotLevel = (value: unknown): value is BotLevel => value === 'easy' || value === 'normal' || value === 'hard';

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
  const app = express(), httpServer = createServer(app);
  const io = new Server(httpServer, {
    maxHttpBufferSize: 16 * 1024,
    allowRequest: (request, callback) => {
      const origin = request.headers.origin;
      if (!origin) return callback(null, true); // Clientes sin cabecera Origin, como pruebas de servidor.
      try {
        const parsed = new URL(origin);
        callback(null, (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host === request.headers.host);
      } catch { callback(null, false); }
    },
  });
  // Solo se confía en un proxy local cuando el despliegue lo configura expresamente.
  if (options.trustLoopbackProxy) app.set('trust proxy', 'loopback');
  const accounts = new AccountStore(options.accountDbPath ?? ':memory:', !!options.emailDelivery);
  const questionStore = new QuestionStore(options.questionDbPath ?? ':memory:', seedQuestions);
  const questions = questionStore.all();
  const authenticatedSockets = new Map<string, string>();
  installAuth(app, accounts, options.enforceGuestTrial ?? false, undefined, options.emailDelivery, userId => {
    for (const [socketId, accountId] of authenticatedSockets) if (accountId === userId) io.sockets.sockets.get(socketId)?.disconnect(true);
  });
  app.use(express.static(path.resolve(process.cwd(), 'public')));
  app.use('/assets', express.static(path.resolve(process.cwd(), 'imagenes')));
  app.get('/api/characters', (_req, res) => res.json(characters));
  const rooms = new Set<Room>();
  httpServer.once('close', () => {
    for (const room of [...rooms]) room.dispose();
    accounts.close(); questionStore.close();
  });
  const privateRooms = new Map<string, Room>();
  const secretRooms = new Map<string, Room>();
  const attachments = new Map<string, { room: Room; detach: () => void }>();
  const releaseSocket = (id: string) => {
    const binding = attachments.get(id); if (!binding) return;
    attachments.delete(id); binding.detach();
  };
  const forgetRoom = (room: Room) => {
    rooms.delete(room);
    if (room.code) privateRooms.delete(room.code);
    for (const [secret, target] of secretRooms) if (target === room) secretRooms.delete(secret);
    for (const [id, binding] of attachments) if (binding.room === room) releaseSocket(id);
  };
  const createRoom = (kind: RoomKind, code: string | null): Room => {
  let room: Room;
  const questionMs = options.questionMs ?? 10_000, feedbackMs = options.feedbackMs ?? 1_500;
  const matchMs = options.matchMs ?? 180_000, damage = options.damage ?? 10;
  const reconnectMs = options.reconnectMs ?? 10_000, rematchMs = options.rematchMs ?? 15_000;
  const offerMs = options.offerMs ?? 20_000;
  const players = new Map<string, Player>();
  const warmups = new Map<string, Warmup>();
  const rounds = new Map<string, { token: string; question: Question; correctIndex: number; deadline: number; timer: ReturnType<typeof setTimeout> }>();
  const scheduled = new Map<string, ReturnType<typeof setTimeout>>();
  const botTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const positions = new Map<string, number>();
  const votes = new Set<string>();
  let phase: 'waiting' | 'playing' | 'finished' = 'waiting';
  let stageUrl: string | null = null;
  let matchDeadline = 0, generation = 0;
  let offerDeadline = 0, offerTimer: ReturnType<typeof setTimeout> | undefined;
  let matchTimer: ReturnType<typeof setTimeout> | undefined, rematchTimer: ReturnType<typeof setTimeout> | undefined;
  const isConnected = (player: Player) => player.botLevel !== null || player.socketId !== null;
  const publicPlayers = () => [...players.values()].map((p) => ({ id: p.id, name: p.name, health: p.health, characterId: p.characterId, streak: p.streak, connected: isConnected(p), isBot: p.botLevel !== null }));
  const broadcast = (event: string, data?: unknown) => { for (const p of players.values()) if (p.socketId) io.to(p.socketId).emit(event, data); };
  const publishPlayers = () => broadcast('players', publicPlayers());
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
  const clearQuestions = () => { generation++; for (const r of rounds.values()) clearTimeout(r.timer); for (const t of scheduled.values()) clearTimeout(t); for (const t of botTimers.values()) clearTimeout(t); rounds.clear(); scheduled.clear(); botTimers.clear(); };
  const cancelOffer = () => { clearTimeout(offerTimer); offerTimer = undefined; offerDeadline = 0; broadcast('match:offer-cancelled'); };
  const scheduleOffer = () => {
    cancelOffer();
    const human = [...players.values()].find((p) => p.botLevel === null);
    if (kind !== 'public' || phase !== 'waiting' || players.size !== 1 || !human?.socketId || !human.characterId) return;
    offerDeadline = performance.now() + offerMs;
    offerTimer = setTimeout(() => { if (phase === 'waiting' && players.size === 1 && human.socketId) send(human.id, 'match:offer-bot'); }, offerMs);
  };
  const createPlayer = (name: string, socketId: string | null, botLevel: BotLevel | null, guestToken: string | null = null, accountId: string | null = null): Player => ({
    id: randomUUID(), name, secret: botLevel ? '' : randomBytes(32).toString('hex'), accountId, guestToken, socketId, botLevel,
    health: 100, characterId: botLevel ? characters[randomInt(characters.length)].id : null, streak: 0, stats: emptyStats(),
    difficulty: 1, categoryOrder: [], lastQuestionId: null, usedQuestions: new Set(), inventory: [], shield: false, lifesteal: false,
    fogUntil: 0, completed: new Set(), specialtyCorrect: 0, ultimateUsed: false,
  });
  const addBot = (level: BotLevel) => {
    const base = `Rival IA · ${botLevels[level].label}`;
    let name = base, suffix = 2;
    while ([...players.values()].some((p) => p.name.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'))) name = `${base} ${suffix++}`;
    const bot = createPlayer(name, null, level);
    players.set(bot.id, bot); cancelOffer(); return bot;
  };
  const closeSession = (reason: string) => {
    clearQuestions(); clearTimeout(matchTimer); clearTimeout(rematchTimer); cancelOffer();
    for (const p of players.values()) clearTimeout(p.reconnectTimer);
    broadcast('session:closed', { reason });
    players.clear(); warmups.clear(); positions.clear(); votes.clear(); phase = 'waiting'; forgetRoom(room);
  };
  const finishMatch = (reason: 'ko' | 'time' | 'abandon', forcedWinner?: string | null) => {
    if (phase !== 'playing') return;
    const score = publicPlayers();
    const winnerId = reason === 'abandon' ? forcedWinner ?? null : score[0].health === score[1].health ? null : score.reduce((a, b) => a.health > b.health ? a : b).id;
    clearTimeout(matchTimer); clearQuestions();
    for (const p of players.values()) { clearTimeout(p.reconnectTimer); p.reconnectTimer = undefined; }
    phase = 'finished'; votes.clear();
    const bot = [...players.values()].find((player) => player.botLevel !== null);
    const rematchAllowed = ![...players.values()].some(p => p.guestToken);
    if (bot && rematchAllowed) votes.add(bot.id);
    const stats = [...players.values()].map((p) => ({ id: p.id, ...p.stats }));
    let historySaved = true;
    try {
      accounts.recordMatches([...players.values()].flatMap(p => p.accountId ? [{ userId: p.accountId, outcome: winnerId === null ? (reason === 'abandon' ? 'cancelled' as const : 'draw' as const) : (winnerId === p.id ? 'win' as const : 'loss' as const), reason, mode: bot ? 'bot' as const : 'human' as const, ...p.stats }] : []));
    } catch { historySaved = false; console.error('No se pudo guardar el historial de la partida.'); }
    broadcast('match:finished', { reason, winnerId, players: score, stats, rematchMs, rematchAllowed, historySaved });
    if (bot && rematchAllowed) broadcast('rematch:status', { accepted: [...votes] });
    rematchTimer = setTimeout(() => closeSession('El tiempo para la revancha terminó. Vuelve al menú.'), rematchMs);
  };
  const sendQuestion = (id: string, session: number) => {
    if (phase !== 'playing' || generation !== session || [...players.values()].some((p) => !isConnected(p))) return;
    if (performance.now() >= matchDeadline) return finishMatch('time');
    const player = players.get(id); if (!player || !isConnected(player)) return;
    const index = positions.get(id) ?? 0;
    const specialty = characters.find((c) => c.id === player.characterId)!.category;
    const inFinalStage = player.completed.size === 7 && player.specialtyCorrect < 2;
    const regularCategories = player.categoryOrder.filter(category => category !== specialty);
    const selectedCategory = inFinalStage ? specialty : regularCategories[index % regularCategories.length];
    const pool = questions.filter((q) => q.category === selectedCategory && q.difficulty === player.difficulty);
    if (!pool.length) return closeSession('El banco de preguntas está incompleto para este nivel y categoría.');
    const question = selectQuestion(pool, player.usedQuestions, player.lastQuestionId);
    player.lastQuestionId = question.id;
    const answers = (options.orderAnswers ?? shuffleCategories)(question.options);
    const correctIndex = answers.indexOf(question.options[question.correctIndex]);
    positions.set(id, index + 1);
    const token = randomUUID(), deadline = performance.now() + questionMs;
    const timer = setTimeout(() => finishQuestion(id, token, null), questionMs);
    rounds.set(id, { token, question, correctIndex, deadline, timer });
    send(id, 'quiz:question', { token, text: question.text, category: question.category, difficulty: question.difficulty, options: answers, durationMs: questionMs });
    if (player.botLevel) {
      considerBotPowerup(player);
      const profile = botLevels[player.botLevel];
      const delay = options.botDelayMs ?? randomInt(profile.minDelay, profile.maxDelay + 1);
      const actualDelay = Math.max(1, Math.min(delay, questionMs - 1));
      botTimers.set(id, setTimeout(() => {
        botTimers.delete(id);
        const accuracy = options.botAccuracy ?? profile.accuracy;
        const answer = randomInt(100) < accuracy ? correctIndex : (correctIndex + 1 + randomInt(3)) % 4;
        finishQuestion(id, token, answer);
      }, actualDelay));
    }
  };
  const startMatch = () => {
    if (players.size !== 2 || [...players.values()].some((p) => !isConnected(p) || !p.characterId)) return;
    const guestTokens = [...players.values()].flatMap(p => p.guestToken ? [p.guestToken] : []);
    if (guestTokens.length && !accounts.consumeGuestTrials(guestTokens)) return closeSession('La prueba de invitado ya se ha utilizado. Inicia sesión o crea una cuenta.');
    clearTimeout(rematchTimer); cancelOffer(); clearQuestions(); warmups.clear(); positions.clear(); votes.clear();
    const categoryNames = [...new Set(questions.map((question) => question.category))];
    let firstCategory: string | undefined;
    for (const p of players.values()) {
      p.health = 100; p.streak = 0; p.stats = emptyStats(); p.inventory = (options.drawPowerups ?? drawPowerups)();
      p.difficulty = 1; p.lastQuestionId = null; p.usedQuestions.clear();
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
    clearTimeout(round.timer); clearTimeout(botTimers.get(id)); botTimers.delete(id); rounds.delete(id);
    const timedOut = answer === null || performance.now() >= round.deadline;
    const correct = !timedOut && answer === round.correctIndex;
    const attacker = players.get(id);
    if (!attacker) return;
    attacker.streak = correct ? attacker.streak + 1 : 0;
    if (timedOut) attacker.stats.timeout++;
    else if (correct) attacker.stats.correct++;
    else attacker.stats.incorrect++;
    attacker.stats.bestStreak = Math.max(attacker.stats.bestStreak, attacker.streak);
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
        attacker.stats.damageDealt += Math.min(opponent.health, attackDamage);
        opponent.health = Math.max(0, opponent.health - attackDamage);
        broadcast('match:health', { players: publicPlayers(), attackerId: id, damage: attackDamage, specialist, healing, blocked });
        sendPrivate(attacker); sendPrivate(opponent);
        if (opponent.health === 0) return finishMatch('ko');
      }
    } else { broadcast('match:health', { players: publicPlayers(), attackerId: id, damage: 0, specialist: false, healing: 0 }); sendPrivate(attacker); }
    if (attacker.botLevel && attacker.completed.size === 7 && attacker.specialtyCorrect === 2 && !attacker.ultimateUsed) {
      useUltimate(attacker);
      if (phase !== 'playing') return;
    }
    const session = generation;
    scheduled.set(id, setTimeout(() => { scheduled.delete(id); sendQuestion(id, session); }, feedbackMs));
  };
  const canAct = () => phase === 'playing' && [...players.values()].every(isConnected);
  const usePowerup = (p: Player, kind: unknown): {ok: boolean; error?: string} => {
    if (!canAct()) return { ok: false, error: 'No puedes usar comodines ahora.' };
    if (performance.now() >= matchDeadline) { finishMatch('time'); return { ok: false, error: 'El combate ha terminado.' }; }
    if (kind !== 'shield' && kind !== 'lifesteal' && kind !== 'fog') return { ok: false, error: 'Comodín desconocido.' };
    const index = p.inventory.indexOf(kind);
    if (index < 0) return { ok: false, error: 'No dispones de este comodín.' };
    const opponent = [...players.values()].find((item) => item.id !== p.id)!;
    p.inventory.splice(index, 1);
    if (kind === 'shield') p.shield = true;
    if (kind === 'lifesteal') p.lifesteal = true;
    if (kind === 'fog') { opponent.fogUntil = performance.now() + 2000; sendPrivate(opponent); }
    sendPrivate(p); broadcast('game:effect', { playerId: p.id, kind });
    return { ok: true };
  };
  const useUltimate = (p: Player): {ok: boolean; error?: string} => {
    if (!canAct()) return { ok: false, error: 'No puedes usar el especial ahora.' };
    if (performance.now() >= matchDeadline) { finishMatch('time'); return { ok: false, error: 'El combate ha terminado.' }; }
    if (p.ultimateUsed || p.completed.size !== 7 || p.specialtyCorrect !== 2) return { ok: false, error: 'El especial aún no está listo.' };
    const opponent = [...players.values()].find((item) => item.id !== p.id)!;
    p.ultimateUsed = true;
    const blocked = opponent.shield; opponent.shield = false;
    const attackDamage = blocked ? 0 : 25;
    p.stats.damageDealt += Math.min(opponent.health, attackDamage);
    opponent.health = Math.max(0, opponent.health - attackDamage);
    sendPrivate(p); sendPrivate(opponent);
    broadcast('match:health', { players: publicPlayers(), attackerId: p.id, damage: attackDamage, specialist: false, healing: 0, blocked, ultimate: true });
    if (opponent.health === 0) finishMatch('ko');
    return { ok: true };
  };
  const considerBotPowerup = (bot: Player) => {
    if (!canAct()) return;
    if (bot.inventory.includes('shield') && !bot.shield) usePowerup(bot, 'shield');
    else if (bot.inventory.includes('lifesteal') && bot.health <= 90 && !bot.lifesteal) usePowerup(bot, 'lifesteal');
    else if (bot.inventory.includes('fog') && randomInt(4) === 0) usePowerup(bot, 'fog');
  };
  const attach = (socket: Socket) => {
    const listeners: Array<{ event: string; handler: Handler }> = [];
    let join!: Handler, resume!: Handler;
    const register = (event: string, handler: Handler) => {
      if (event === 'join') { join = handler; return; }
      if (event === 'session:resume') { resume = handler; return; }
      const wrapped: Handler = event === 'disconnect' ? (...args) => { try { handler(...args); } finally { releaseSocket(socket.id); } } : handler;
      socket.on(event, wrapped); listeners.push({ event, handler: wrapped });
    };
    const detach = () => { for (const listener of listeners) socket.off(listener.event, listener.handler); };
    register('join', (rawName: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      if (findSocket(socket.id)) return ack({ ok: false, error: 'Ya estás en la sala.' });
      const request = typeof rawName === 'string' ? { name: rawName, mode: 'online', botLevel: 'normal' } : rawName;
      if (!request || typeof request !== 'object') return ack({ ok: false, error: 'Escribe un nombre válido.' });
      const { name: proposedName, mode = 'online', botLevel = 'normal', guestToken = null, accountId = null } = request as { name?: unknown; mode?: unknown; botLevel?: unknown; guestToken?: string | null; accountId?: string | null };
      if (typeof proposedName !== 'string') return ack({ ok: false, error: 'Escribe un nombre válido.' });
      if (/[\p{Cc}\p{Cf}]/u.test(proposedName)) return ack({ ok: false, error: 'El nombre contiene caracteres no permitidos.' });
      if (mode !== 'online' && mode !== 'bot') return ack({ ok: false, error: 'Selecciona un modo válido.' });
      if (mode === 'bot' && !isBotLevel(botLevel)) return ack({ ok: false, error: 'Selecciona un nivel de IA válido.' });
      const name = proposedName.normalize('NFC').trim().replace(/\s+/g, ' ');
      if (name.length < 2 || name.length > (name.startsWith('@') ? 21 : 20) || /[\u0000-\u001f\u007f]/.test(name)) return ack({ ok: false, error: 'El nombre debe tener entre 2 y 20 caracteres.' });
      if (players.size >= 2 || phase !== 'waiting' || (mode === 'bot' && players.size !== 0)) return ack({ ok: false, error: 'La sala está ocupada. Inténtalo cuando termine la partida.' });
      if ([...players.values()].some((p) => p.name.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'))) return ack({ ok: false, error: 'Ese nombre ya está en uso.' });
      const player = createPlayer(name, socket.id, null, guestToken, accountId);
      players.set(player.id, player);
      warmups.set(player.id, new Warmup(questions, { orderAnswers: options.orderAnswers }));
      if (mode === 'bot' && isBotLevel(botLevel)) addBot(botLevel); else if (players.size === 2) cancelOffer();
      ack({ ok: true, id: player.id, secret: player.secret }); publishPlayers();
    });
    register('warmup:next', (ack: unknown) => {
      if (typeof ack !== 'function') return;
      const player = findSocket(socket.id);
      const warmup = player && phase === 'waiting' ? warmups.get(player.id) : undefined;
      if (!warmup) return ack({ ok: false, error: 'La trivia de espera no está disponible.' });
      ack(warmup.next());
    });
    register('warmup:answer', (data: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      const player = findSocket(socket.id);
      const warmup = player && phase === 'waiting' ? warmups.get(player.id) : undefined;
      if (!warmup) return ack({ ok: false, error: 'La trivia de espera no está disponible.' });
      ack(warmup.answer(data));
    });
    register('character:select', (characterId: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      const p = findSocket(socket.id);
      if (!p || phase !== 'waiting' || p.characterId) return ack({ ok: false, error: 'No puedes cambiar de personaje ahora.' });
      if (typeof characterId !== 'string' || !characters.some((character) => character.id === characterId)) return ack({ ok: false, error: 'Selecciona un personaje válido.' });
      p.characterId = characterId; ack({ ok: true }); publishPlayers();
      if (players.size === 2 && [...players.values()].every((player) => player.characterId)) startMatch();
      else scheduleOffer();
    });
    register('lobby:leave', (ack: unknown) => {
      if (typeof ack !== 'function') return;
      const player = findSocket(socket.id);
      if (!player || phase !== 'waiting') return ack({ ok: false, error: 'La partida ya ha comenzado.' });
      players.delete(player.id);
      warmups.delete(player.id);
      secretRooms.delete(player.secret);
      for (const bot of [...players.values()].filter((item) => item.botLevel !== null)) players.delete(bot.id);
      ack({ ok: true }); releaseSocket(socket.id); publishPlayers();
      if (players.size === 0) { cancelOffer(); forgetRoom(room); } else scheduleOffer();
    });
    register('bot:offer:accept', (level: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      const player = findSocket(socket.id);
      if (!player || phase !== 'waiting' || players.size !== 1 || !player.characterId || !offerDeadline || performance.now() < offerDeadline) return ack({ ok: false, error: 'La opción de IA aún no está disponible.' });
      if (!isBotLevel(level)) return ack({ ok: false, error: 'Selecciona un nivel de IA válido.' });
      addBot(level); ack({ ok: true }); publishPlayers(); startMatch();
    });
    register('session:resume', (secret: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      if (typeof secret !== 'string' || findSocket(socket.id)) return ack({ ok: false });
      const p = [...players.values()].find((item) => item.botLevel === null && item.secret === secret);
      if (!p || p.socketId || phase !== 'playing' || !p.reconnectDeadline || performance.now() >= p.reconnectDeadline || performance.now() >= matchDeadline) return ack({ ok: false });
      if (p.accountId && accounts.session(readSessionCookie(socket.handshake.headers.cookie))?.id !== p.accountId) return ack({ ok: false });
      clearTimeout(p.reconnectTimer); p.reconnectTimer = undefined; p.reconnectDeadline = undefined; p.socketId = socket.id;
      ack({ ok: true, id: p.id }); publishPlayers();
      if ([...players.values()].every(isConnected)) {
        broadcast('match:resumed', { durationMs: Math.max(0, matchDeadline - performance.now()), players: publicPlayers(), stageUrl });
        for (const player of players.values()) sendPrivate(player);
        for (const id of players.keys()) sendQuestion(id, generation);
      } else send(p.id, 'match:paused', { message: 'Esperando a que vuelva el otro jugador.' });
    });
    register('quiz:answer', (data: unknown) => {
      const p = findSocket(socket.id); if (!p || !data || typeof data !== 'object') return;
      const { token, index } = data as { token?: unknown; index?: unknown };
      if (typeof token !== 'string' || !Number.isInteger(index) || (index as number) < 0 || (index as number) > 3) return;
      finishQuestion(p.id, token, index);
    });
    register('powerup:use', (kind: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      const p = findSocket(socket.id);
      if (!p) return ack({ ok: false, error: 'No estás en una partida.' });
      ack(usePowerup(p, kind));
    });
    register('ultimate:use', (ack: unknown) => {
      if (typeof ack !== 'function') return;
      const p = findSocket(socket.id);
      if (!p) return ack({ ok: false, error: 'No estás en una partida.' });
      ack(useUltimate(p));
    });
    register('rematch:accept', (ack: unknown) => {
      if (typeof ack !== 'function') return;
      const p = findSocket(socket.id);
      if (!p || phase !== 'finished') return ack({ ok: false });
      if ([...players.values()].some(player => player.guestToken)) return ack({ ok: false, error: 'La prueba de invitado ha terminado. Inicia sesión para jugar de nuevo.' });
      votes.add(p.id); ack({ ok: true }); broadcast('rematch:status', { accepted: [...votes] });
      if (votes.size === 2 && [...players.values()].every(isConnected)) startMatch();
    });
    register('rematch:decline', () => { if (phase === 'finished' && findSocket(socket.id)) closeSession('La revancha no ha sido aceptada.'); });
    register('disconnect', () => {
      const p = findSocket(socket.id); if (!p) return;
      p.socketId = null;
      if (phase === 'waiting') {
        players.delete(p.id);
        warmups.delete(p.id);
        secretRooms.delete(p.secret);
        for (const bot of [...players.values()].filter((item) => item.botLevel !== null)) players.delete(bot.id);
        publishPlayers();
        if (players.size === 0) { cancelOffer(); forgetRoom(room); } else scheduleOffer();
        return;
      }
      if (phase === 'finished') { closeSession('Un jugador ha salido. La revancha se ha cancelado.'); return; }
      clearQuestions(); publishPlayers();
      p.reconnectDeadline = performance.now() + reconnectMs;
      broadcast('match:paused', { message: `${p.name} se ha desconectado. Esperando hasta ${Math.ceil(reconnectMs / 1000)} segundos.` });
      p.reconnectTimer = setTimeout(() => {
        if (phase !== 'playing' || p.socketId) return;
        const opponent = [...players.values()].find((item) => item.id !== p.id && isConnected(item));
        finishMatch('abandon', opponent?.id ?? null);
        if (!opponent) closeSession('Ambos jugadores se han desconectado.');
      }, reconnectMs);
    });
    return { join, resume, detach };
  };
  room = { kind, code, canJoin: () => phase === 'waiting' && players.size < 2, isEmpty: () => players.size === 0, dispose: () => closeSession('El servidor se está cerrando.'), attach };
  rooms.add(room);
  if (code) privateRooms.set(code, room);
  return room;
  };
  const makeCode = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code: string;
    do { code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(''); } while (privateRooms.has(code));
    return code;
  };
  io.on('connection', (socket) => {
    const connectedAccount = accounts.session(readSessionCookie(socket.handshake.headers.cookie));
    if (connectedAccount) authenticatedSockets.set(socket.id, connectedAccount.id);
    socket.once('disconnect', () => authenticatedSockets.delete(socket.id));
    socket.on('join', (raw: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      if (attachments.has(socket.id)) return ack({ ok: false, error: 'Ya estás en una sala.' });
      const request = typeof raw === 'string' ? { name: raw, mode: 'online' } : raw;
      if (!request || typeof request !== 'object') return ack({ ok: false, error: 'Datos de entrada inválidos.' });
      const data = request as { name?: unknown; mode?: unknown; code?: unknown; botLevel?: unknown };
      const user = accounts.session(readSessionCookie(socket.handshake.headers.cookie));
      const guestToken = options.enforceGuestTrial && !user ? readGuestCookie(socket.handshake.headers.cookie) : null;
      if (options.enforceGuestTrial && !user && !accounts.guestTrialAvailable(guestToken)) return ack({ ok: false, error: 'La prueba de invitado no está disponible. Inicia sesión o crea una cuenta.' });
      if (!user && typeof data.name === 'string' && data.name.trim().startsWith('@')) return ack({ ok: false, error: 'Los nombres con @ son para cuentas registradas. Inicia sesión o usa otro nombre.' });
      if (!user && accounts.isReserved(data.name)) return ack({ ok: false, error: 'Este nombre está registrado. Inicia sesión o usa otro nombre.' });
      const mode = data.mode ?? 'online';
      let room: Room | undefined;
      if (mode === 'online') room = [...rooms].find((item) => item.kind === 'public' && item.canJoin()) ?? createRoom('public', null);
      else if (mode === 'bot') room = createRoom('bot', null);
      else if (mode === 'private-create') room = createRoom('private', makeCode());
      else if (mode === 'private-join') {
        const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
        if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return ack({ ok: false, error: 'Introduce un código válido de seis caracteres.' });
        room = privateRooms.get(code);
        if (!room) return ack({ ok: false, error: 'No existe una sala activa con ese código.' });
        if (!room.canJoin()) return ack({ ok: false, error: 'La sala está llena o ya ha comenzado.' });
      } else return ack({ ok: false, error: 'Selecciona un modo válido.' });
      const target = room;
      const binding = target.attach(socket);
      attachments.set(socket.id, { room: target, detach: binding.detach });
      const normalized = { ...data, guestToken, accountId: user?.id ?? null, name: user ? `@${user.username}` : data.name, mode: mode === 'bot' ? 'bot' : 'online' };
      binding.join(normalized, (result: { ok: boolean; secret?: string }) => {
        if (!result.ok) { releaseSocket(socket.id); if (target.isEmpty()) forgetRoom(target); return ack(result); }
        if (result.secret) secretRooms.set(result.secret, target);
        ack({ ...result, roomCode: target.code });
      });
    });
    socket.on('session:resume', (secret: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      if (typeof secret !== 'string' || attachments.has(socket.id)) return ack({ ok: false });
      const target = secretRooms.get(secret); if (!target) return ack({ ok: false });
      const binding = target.attach(socket);
      attachments.set(socket.id, { room: target, detach: binding.detach });
      binding.resume(secret, (result: { ok: boolean }) => {
        if (!result.ok) releaseSocket(socket.id);
        ack({ ...result, roomCode: result.ok ? target.code : null });
      });
    });
  });
  return { httpServer, io };
}
if (require.main === module) {
  const rawPort = process.env.PORT ?? '3000';
  if (!/^\d+$/.test(rawPort) || Number(rawPort) > 65535) throw new Error('PORT debe ser un número entre 0 y 65535.');
  const port = Number(rawPort);
  const trustLoopbackProxy = process.env.TRIVIA_TRUST_LOOPBACK_PROXY === '1';
  const host = process.env.TRIVIA_HOST || '0.0.0.0';
  if (trustLoopbackProxy && host !== '127.0.0.1' && host !== '::1') throw new Error('El proxy local exige TRIVIA_HOST=127.0.0.1 o ::1.');
  const dataDir = path.resolve(process.env.TRIVIA_DATA_DIR || path.join(process.cwd(), 'data'));
  mkdirSync(dataDir, { recursive: true });
  const emailEnabled = process.env.TRIVIA_EMAIL_VERIFICATION === '1';
  const smtpUrl = process.env.TRIVIA_SMTP_URL, emailFrom = process.env.TRIVIA_EMAIL_FROM, publicOrigin = process.env.TRIVIA_PUBLIC_ORIGIN;
  if (emailEnabled && (!smtpUrl || !emailFrom || !publicOrigin)) throw new Error('Para verificar correo configura SMTP, remitente y origen HTTPS.');
  const emailDelivery = emailEnabled ? createEmailDelivery(smtpUrl!, emailFrom!, publicOrigin!) : undefined;
  const server = createGameServer({ accountDbPath: path.join(dataDir, 'accounts.sqlite'), questionDbPath: path.join(dataDir, 'questions.sqlite'), enforceGuestTrial: true, trustLoopbackProxy, emailDelivery });
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    console.log(`Cerrando Trivia Fighter (${signal})…`);
    void server.io.close((error?: Error) => {
      if (error) { console.error('No se pudo cerrar el servidor correctamente.'); process.exitCode = 1; }
      else console.log('Servidor cerrado.');
    }).catch(() => { console.error('No se pudo cerrar el servidor correctamente.'); process.exitCode = 1; });
  });
  server.httpServer.listen(port, host, () => {
    const address = server.httpServer.address();
    const actualPort = address && typeof address !== 'string' ? address.port : port;
    console.log(`Trivia Fighter: http://localhost:${actualPort}`);
  });
}
