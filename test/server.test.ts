import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import { questions } from '../src/questions';
import { characters } from '../src/characters';

const createTestGameServer = (options: Parameters<typeof createGameServer>[0] = {}) =>
  createGameServer({ orderAnswers: (answers) => [...answers], ...options, orderCategories: (categories) => [...categories] });

test('el banco cubre ocho categorías y cinco niveles con respuestas válidas', () => {
  assert.ok(questions.length >= 128);
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length);
  for (const q of questions) {
    assert.ok(q.text.trim().length > 0 && q.text.length <= 120, q.id);
    assert.equal(q.options.length, 4, q.id);
    assert.equal(new Set(q.options.map((option) => option.trim().toLocaleLowerCase('es'))).size, 4, q.id);
    assert.ok(q.options.every((option) => option.trim().length > 0), q.id);
    assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4, q.id);
  }
  assert.equal(new Set(questions.map((q) => q.category)).size, 8);
  for (const character of characters) for (let level = 1; level <= 5; level++) {
    const matches = questions.filter((q) => q.category === character.category && q.difficulty === level);
    assert.ok(matches.length >= 3, `${character.category}: nivel ${level}`);
  }
});

test('la dificultad sube y baja de forma individual, respeta límites y sobrevive a una reconexión', async (t) => {
  const server = createTestGameServer({ damage: 0, questionMs: 1200, feedbackMs: 5, matchMs: 20000, reconnectMs: 500, rematchMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => { sockets.forEach((s) => s.disconnect()); server.io.close(); });
  const connect = async () => { const s = client(url, { forceNew: true, reconnection: false }); sockets.push(s); await new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); }); return s; };
  const next = <T>(s: Socket, e: string) => new Promise<T>((resolve) => s.once(e, resolve));
  type Q = {token: string; text: string; difficulty: number};
  const a = await connect(), b = await connect();
  const pa = await joinAndSelect(a, 'Javier');
  const initialA = next<Q>(a, 'quiz:question'), initialB = next<Q>(b, 'quiz:question');
  await joinAndSelect(b, 'ChatGPT');
  let q = await initialA; assert.equal(q.difficulty, 1); assert.equal((await initialB).difficulty, 1);
  for (const expected of [2, 3, 4, 5, 5]) {
    const upcoming = next<Q>(a, 'quiz:question');
    a.emit('quiz:answer', { token: q.token, index: questions.find((item) => item.text === q.text)!.correctIndex });
    q = await upcoming; assert.equal(q.difficulty, expected);
  }
  const afterWrong = next<Q>(a, 'quiz:question');
  const answer = questions.find((item) => item.text === q.text)!.correctIndex;
  a.emit('quiz:answer', { token: q.token, index: (answer + 1) % 4 });
  q = await afterWrong; assert.equal(q.difficulty, 4);
  const afterTimeout = next<Q>(a, 'quiz:question');
  q = await afterTimeout; assert.equal(q.difficulty, 3);
  const paused = next<unknown>(b, 'match:paused'); a.disconnect(); await paused;
  const restored = await connect();
  const privateState = next<{difficulty: number}>(restored, 'game:private');
  const newQuestion = next<Q>(restored, 'quiz:question');
  const ack: {ok: boolean; id: string} = await new Promise((resolve) => restored.emit('session:resume', pa.secret, resolve));
  assert.equal(ack.ok, true); assert.equal(ack.id, pa.id);
  assert.equal((await privateState).difficulty, 3); q = await newQuestion; assert.equal(q.difficulty, 3);
  for (const expected of [2, 1, 1]) {
    const upcoming = next<Q>(restored, 'quiz:question');
    const correct = questions.find((item) => item.text === q.text)!.correctIndex;
    restored.emit('quiz:answer', { token: q.token, index: (correct + 1) % 4 });
    q = await upcoming; assert.equal(q.difficulty, expected);
  }
});

test('el servidor valida correctamente las respuestas cuando se cambia su orden', async (t) => {
  const server = createTestGameServer({ orderAnswers: (answers) => [...answers].reverse(), reconnectMs: 30, rematchMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const next = <T>(s: Socket, e: string) => new Promise<T>((resolve) => s.once(e, resolve));
  await joinAndSelect(a, 'Javier');
  const question = next<{token: string; text: string; options: string[]; correctIndex?: number}>(a, 'quiz:question');
  await joinAndSelect(b, 'ChatGPT');
  const q = await question, original = questions.find((item) => item.text === q.text)!;
  assert.equal(q.correctIndex, undefined);
  assert.notDeepEqual(q.options, original.options);
  const result = next<{outcome: string}>(a, 'quiz:result');
  a.emit('quiz:answer', { token: q.token, index: q.options.indexOf(original.options[original.correctIndex]) });
  assert.equal((await result).outcome, 'correct');
});

async function joinAndSelect(s: Socket, name: string): Promise<{ok: boolean; id: string; secret: string}> {
  const result: {ok: boolean; id: string; secret: string} = await new Promise((resolve) => s.emit('join', name, resolve));
  if (result.ok) {
    const selected: {ok: boolean} = await new Promise((resolve) => s.emit('character:select', name === 'Javier' ? 'valeria' : 'atlas', resolve));
    assert.equal(selected.ok, true);
  }
  return result;
}

test('nombres equivalentes en Unicode no se duplican en la misma sala', async (t) => {
  const server = createTestGameServer();
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = (socket: Socket, name: string): Promise<{ok: boolean; error?: string}> => new Promise(resolve => socket.emit('join', name, resolve));
  assert.equal((await join(a, 'José')).ok, true);
  const duplicate = await join(b, ' JOSE\u0301 ');
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.error ?? '', /nombre.*uso/i);
  assert.equal((await join(b, 'María')).ok, true);
});

test('se rechazan caracteres de control o formato invisibles en los nombres', async (t) => {
  const server = createTestGameServer();
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const a = client(`http://127.0.0.1:${address.port}`);
  t.after(() => { a.disconnect(); server.io.close(); });
  await new Promise<void>((resolve, reject) => { a.once('connect', resolve); a.once('connect_error', reject); });
  const join = (name: string): Promise<{ok: boolean; error?: string}> => new Promise(resolve => a.emit('join', name, resolve));
  for (const invalid of ['Ja\u200bvier', 'Javier\n', 'Ja\u202evier']) {
    const result = await join(invalid);
    assert.equal(result.ok, false);
    assert.match(result.error ?? '', /caracteres no permitidos/i);
  }
  assert.equal((await join('Javier')).ok, true);
});

test('una respuesta duplicada o con identificador ajeno no causa daño adicional', async (t) => {
  const server = createTestGameServer({ feedbackMs: 2000, questionMs: 5000 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  await joinAndSelect(a, 'Javier');
  const question = new Promise<{token: string; text: string}>((resolve) => a.once('quiz:question', resolve));
  const rival = await joinAndSelect(b, 'ChatGPT');
  const q = await question, index = questions.find(item => item.text === q.text)!.correctIndex;
  let healthEvents = 0, resultEvents = 0;
  a.on('match:health', () => healthEvents++); a.on('quiz:result', () => resultEvents++);
  const hit = new Promise<{players: Array<{id: string; health: number}>; damage: number}>((resolve) => a.once('match:health', resolve));
  a.emit('quiz:answer', { token: 'no-es-la-pregunta', index });
  a.emit('quiz:answer', { token: q.token, index });
  a.emit('quiz:answer', { token: q.token, index });
  const event = await hit;
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(healthEvents, 1); assert.equal(resultEvents, 1);
  assert.equal(event.players.find(player => player.id === rival.id)?.health, 100 - event.damage);
});

test('cada sala limita a dos jugadores y valida nombres', async (t) => {
  const server = createTestGameServer({ reconnectMs: 30, rematchMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const sockets: Socket[] = [];
  t.after(() => { sockets.forEach((s) => s.disconnect()); server.io.close(); });
  async function connect() {
    const s = client(url, { forceNew: true }); sockets.push(s);
    await new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); });
    return s;
  }
  const a = await connect(), b = await connect(), c = await connect();
  const join = joinAndSelect;
  const first = await join(a, 'Javier'); assert.equal(first.ok, true); assert.ok(first.id);
  assert.equal((await join(b, 'javier')).ok, false);
  const second = await join(b, 'Xavier'); assert.equal(second.ok, true); assert.notEqual(second.id, first.id);
  const cPlayers = new Promise<Array<{name: string}>>((resolve) => c.once('players', resolve));
  assert.equal((await join(c, 'Tercero')).ok, true);
  assert.deepEqual((await cPlayers).map((player) => player.name), ['Tercero']);
  const closed = new Promise<void>((resolve) => a.once('session:closed', resolve));
  b.disconnect();
  await closed;
  assert.equal((await join(c, 'Tercero')).ok, false);
});

test('preguntas independientes: acierto, fallo y tiempo agotado', async (t) => {
  const server = createTestGameServer({ questionMs: 300, feedbackMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = joinAndSelect;
  const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
  type VisibleQuestion = { token: string; text: string; options: string[]; correctIndex?: number };
  type Result = { token: string; outcome: string };
  await join(a, 'Javier');
  const qaPromise = next<VisibleQuestion>(a, 'quiz:question');
  const qbPromise = next<VisibleQuestion>(b, 'quiz:question');
  await join(b, 'ChatGPT');
  const [qa, qb] = await Promise.all([qaPromise, qbPromise]);
  assert.notEqual(qa.text, qb.text);
  assert.equal(qa.correctIndex, undefined);
  const correctA = questions.find((q) => q.text === qa.text)!.correctIndex;
  const correctB = questions.find((q) => q.text === qb.text)!.correctIndex;
  const ra = next<Result>(a, 'quiz:result'), rb = next<Result>(b, 'quiz:result');
  const nextA = next<VisibleQuestion>(a, 'quiz:question');
  a.emit('quiz:answer', { token: qa.token, index: correctA });
  a.emit('quiz:answer', { token: qa.token, index: correctA });
  b.emit('quiz:answer', { token: qb.token, index: (correctB + 1) % 4 });
  assert.equal((await ra).outcome, 'correct');
  assert.equal((await rb).outcome, 'incorrect');
  const timeoutQuestion = await nextA;
  const timedOut = await next<Result>(a, 'quiz:result');
  assert.equal(timedOut.token, timeoutQuestion.token);
  assert.equal(timedOut.outcome, 'timeout');
});

test('daño validado produce K.O. y detiene la partida', async (t) => {
  const server = createTestGameServer({ damage: 100, feedbackMs: 20 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = joinAndSelect;
  const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
  const playerA = await join(a, 'Javier');
  const questionPromise = next<{token: string; text: string; durationMs: number}>(a, 'quiz:question');
  const started = next<{players: Array<{health: number}>}>(a, 'match:started');
  const playerB = await join(b, 'ChatGPT');
  assert.deepEqual((await started).players.map((p) => p.health), [100, 100]);
  const question = await questionPromise;
  assert.equal(question.durationMs, 10_000, 'el tiempo por defecto debe ser de 10 segundos');
  const resultA = next<{winnerId: string; reason: string; players: Array<{id: string; health: number}>; stats: Array<{id: string; correct: number; incorrect: number; timeout: number; bestStreak: number; damageDealt: number}>}>(a, 'match:finished');
  const resultB = next<{winnerId: string; reason: string}>(b, 'match:finished');
  a.emit('quiz:answer', {token: question.token, index: questions.find((q) => q.text === question.text)!.correctIndex});
  const [endA, endB] = await Promise.all([resultA, resultB]);
  assert.equal(endA.reason, 'ko'); assert.equal(endA.winnerId, playerA.id); assert.equal(endB.winnerId, playerA.id);
  assert.equal(endA.players.find((p) => p.id === playerB.id)?.health, 0);
  assert.deepEqual(endA.stats.find((p) => p.id === playerA.id), { id: playerA.id, correct: 1, incorrect: 0, timeout: 0, bestStreak: 1, damageDealt: 100 });
  assert.deepEqual(endA.stats.find((p) => p.id === playerB.id), { id: playerB.id, correct: 0, incorrect: 0, timeout: 0, bestStreak: 0, damageDealt: 0 });
});

test('al terminar el tiempo gana quien conserva más vida y se reconoce el empate', async (t) => {
  for (const doDamage of [false, true]) {
    const server = createTestGameServer({ matchMs: 150, questionMs: 1000, feedbackMs: 1000 });
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}`;
    const a = client(url), b = client(url, { forceNew: true });
    t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
    await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
    const join = joinAndSelect;
    const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
    const playerA = await join(a, 'Javier');
    const question = next<{token: string; text: string}>(a, 'quiz:question');
    const ended = next<{winnerId: string | null; reason: string}>(a, 'match:finished');
    await join(b, 'ChatGPT');
    const q = await question;
    if (doDamage) a.emit('quiz:answer', { token: q.token, index: questions.find((item) => item.text === q.text)!.correctIndex });
    const result = await ended;
    assert.equal(result.reason, 'time');
    assert.equal(result.winnerId, doDamage ? playerA.id : null);
    a.disconnect(); b.disconnect(); server.io.close();
  }
});

test('reconexión conserva identidad y vida, rechaza credenciales falsas y continúa', async (t) => {
  const server = createTestGameServer({ reconnectMs: 500, matchMs: 5000 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => { sockets.forEach((s) => s.disconnect()); server.io.close(); });
  const connect = async () => { const s = client(url, { forceNew: true, reconnection: false }); sockets.push(s); await new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); }); return s; };
  const next = <T>(s: Socket, e: string) => new Promise<T>((resolve) => s.once(e, resolve));
  const join = joinAndSelect;
  const a = await connect(), b = await connect();
  const pa = await join(a, 'Javier');
  const question = next<{token: string; text: string}>(a, 'quiz:question');
  const pb = await join(b, 'ChatGPT');
  const q = await question;
  const health = next<{players: Array<{id: string; health: number}>}>(a, 'match:health');
  a.emit('quiz:answer', { token: q.token, index: questions.find((item) => item.text === q.text)!.correctIndex });
  assert.equal((await health).players.find((p) => p.id === pb.id)?.health, 90);
  const paused = next<unknown>(a, 'match:paused'); b.disconnect(); await paused;
  const stranger = await connect();
  const attempt = (s: Socket, secret: string): Promise<{ok: boolean; id?: string}> => new Promise((resolve) => s.emit('session:resume', secret, resolve));
  assert.equal((await attempt(stranger, 'incorrecta')).ok, false);
  const resumedA = next<{players: Array<{id: string; health: number}>}>(a, 'match:resumed');
  const resumedB = next<unknown>(stranger, 'match:resumed');
  const restored = await attempt(stranger, pb.secret);
  assert.equal(restored.ok, true); assert.equal(restored.id, pb.id);
  const state = await resumedA; await resumedB;
  assert.equal(state.players.find((p) => p.id === pb.id)?.health, 90);
  assert.equal(state.players.find((p) => p.id === pa.id)?.health, 100);
});

test('abandono tras el plazo y caducidad de la revancha', async (t) => {
  const server = createTestGameServer({ reconnectMs: 60, rematchMs: 70 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = joinAndSelect;
  const pa = await join(a, 'Javier'); const pb = await join(b, 'ChatGPT');
  const end = new Promise<{reason: string; winnerId: string}>((resolve) => a.once('match:finished', resolve));
  const closed = new Promise<void>((resolve) => a.once('session:closed', resolve));
  b.disconnect(); const result = await end;
  assert.equal(result.reason, 'abandon'); assert.equal(result.winnerId, pa.id);
  const late = client(url, { forceNew: true }); t.after(() => late.disconnect());
  await new Promise<void>((resolve, reject) => { late.once('connect', resolve); late.once('connect_error', reject); });
  const retry: {ok: boolean} = await new Promise((resolve) => late.emit('session:resume', pb.secret, resolve));
  assert.equal(retry.ok, false);
  await closed;
});

test('revancha requiere dos aceptaciones y reinicia salud', async (t) => {
  const server = createTestGameServer({ damage: 100, rematchMs: 500 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = joinAndSelect;
  const next = <T>(s: Socket, e: string) => new Promise<T>((resolve) => s.once(e, resolve));
  const playerA = await join(a, 'Javier'); const qPromise = next<{token: string; text: string}>(a, 'quiz:question');
  await join(b, 'ChatGPT'); const q = await qPromise;
  const endA = next<unknown>(a, 'match:finished'), endB = next<unknown>(b, 'match:finished');
  a.emit('quiz:answer', {token: q.token, index: questions.find((item) => item.text === q.text)!.correctIndex});
  await Promise.all([endA, endB]);
  let restarted = 0; a.on('match:started', () => restarted++);
  const accept = (s: Socket): Promise<{ok: boolean}> => new Promise((resolve) => s.emit('rematch:accept', resolve));
  assert.equal((await accept(a)).ok, true); assert.equal((await accept(a)).ok, true);
  assert.equal(restarted, 0);
  const start = next<{players: Array<{health: number}>}>(a, 'match:started');
  const rematchQuestion = next<{difficulty: number; token: string; text: string}>(a, 'quiz:question');
  assert.equal((await accept(b)).ok, true);
  assert.deepEqual((await start).players.map((p) => p.health), [100, 100]);
  const nextQuestion = await rematchQuestion;
  assert.equal(nextQuestion.difficulty, 1);
  const secondEnd = next<{stats: Array<{id: string; correct: number; damageDealt: number}>}>(a, 'match:finished');
  a.emit('quiz:answer', {token: nextQuestion.token, index: questions.find((item) => item.text === nextQuestion.text)!.correctIndex});
  const stats = (await secondEnd).stats.find((entry) => entry.id === playerA.id);
  assert.equal(stats?.correct, 1);
  assert.equal(stats?.damageDealt, 100);
});

test('espera a ambos personajes y aplica especialidad y curación sin superar 100', async (t) => {
  const server = createTestGameServer({ feedbackMs: 20, questionMs: 5000, matchMs: 10000 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = (s: Socket, name: string): Promise<{id: string}> => new Promise((resolve) => s.emit('join', name, resolve));
  const select = (s: Socket, character: string): Promise<{ok: boolean}> => new Promise((resolve) => s.emit('character:select', character, resolve));
  const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
  type Q = { token: string; text: string; category: string };
  type Health = { players: Array<{id: string; health: number; streak: number}>; damage: number; healing: number; specialist: boolean };
  const pa = await join(a, 'Javier'), pb = await join(b, 'ChatGPT');
  assert.equal((await select(a, 'desconocido')).ok, false);
  let starts = 0; a.on('match:started', () => starts++);
  assert.equal((await select(a, 'atlas')).ok, true); assert.equal(starts, 0);
  const qa1 = next<Q>(a, 'quiz:question'), qb1 = next<Q>(b, 'quiz:question');
  const started = next<{stageUrl: string; players: Array<{characterId: string}>}>(a, 'match:started');
  assert.equal((await select(b, 'valeria')).ok, true);
  const start = await started; assert.match(start.stageUrl, /^\/assets\/escenarios\//);
  assert.deepEqual(start.players.map((p) => p.characterId), ['atlas', 'valeria']);
  assert.equal((await select(a, 'lexia')).ok, false);
  const [first, rival] = await Promise.all([qa1, qb1]);
  const hitA = next<Health>(a, 'match:health');
  b.emit('quiz:answer', { token: rival.token, index: questions.find((q) => q.text === rival.text)!.correctIndex });
  assert.equal((await hitA).players.find((p) => p.id === pa.id)?.health, 90);
  const hitB = next<Health>(a, 'match:health'); const qa2 = next<Q>(a, 'quiz:question');
  a.emit('quiz:answer', { token: first.token, index: questions.find((q) => q.text === first.text)!.correctIndex });
  const bonus = await hitB; assert.equal(bonus.damage, 10); assert.equal(bonus.specialist, false);
  assert.equal(bonus.players.find((p) => p.id === pb.id)?.health, 90);
  const second = await qa2; const hitC = next<Health>(a, 'match:health'); const qa3 = next<Q>(a, 'quiz:question');
  a.emit('quiz:answer', { token: second.token, index: questions.find((q) => q.text === second.text)!.correctIndex });
  assert.equal((await hitC).damage, 10);
  const third = await qa3; const heal = next<Health>(a, 'match:health');
  a.emit('quiz:answer', { token: third.token, index: questions.find((q) => q.text === third.text)!.correctIndex });
  const result = await heal; assert.equal(result.healing, 5);
  assert.equal(result.players.find((p) => p.id === pa.id)?.health, 95);
  assert.equal(result.players.find((p) => p.id === pa.id)?.streak, 3);
  for (let streak = 4; streak <= 9; streak++) {
    const q = await next<Q>(a, 'quiz:question'); const update = next<Health>(a, 'match:health');
    a.emit('quiz:answer', { token: q.token, index: questions.find((item) => item.text === q.text)!.correctIndex });
    const state = await update;
    if (streak >= 8) { assert.equal(q.category, 'Geografía'); assert.equal(state.damage, 12); assert.equal(state.specialist, true); }
    if (streak === 6 || streak === 9) assert.equal(state.players.find((p) => p.id === pa.id)?.health, 100);
    if (streak === 9) assert.equal(state.healing, 0);
  }
  const wrong = await next<Q>(a, 'quiz:question'); const reset = next<Health>(a, 'match:health');
  const answer = questions.find((q) => q.text === wrong.text)!.correctIndex;
  a.emit('quiz:answer', { token: wrong.token, index: (answer + 1) % 4 });
  assert.equal((await reset).players.find((p) => p.id === pa.id)?.streak, 0);
});

test('el catálogo y las imágenes de los ocho personajes están disponibles', async (t) => {
  const server = createTestGameServer();
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  t.after(() => server.io.close());
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const response = await fetch(`${url}/api/characters`); assert.equal(response.status, 200);
  const characters = await response.json() as Array<{imageUrl: string; stageUrl: string}>;
  assert.equal(characters.length, 8);
  for (const character of characters) {
    const sprite = await fetch(`${url}${character.imageUrl}`); assert.equal(sprite.status, 200, character.imageUrl);
    assert.match(sprite.headers.get('content-type') ?? '', /^image\/png/);
    const bytes = new Uint8Array(await sprite.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(bytes[25], 6, 'el PNG debe incluir canal alfa RGBA');
    const stage = await fetch(`${url}${character.stageUrl}`); assert.equal(stage.status, 200, character.stageUrl);
    assert.match(stage.headers.get('content-type') ?? '', /^image\/jpeg/);
    await stage.arrayBuffer();
  }
});

test('escudo bloquea un golpe y robo de vida cura el siguiente acierto una sola vez', async (t) => {
  const server = createTestGameServer({ drawPowerups: () => ['shield', 'lifesteal'], feedbackMs: 10, reconnectMs: 30, rematchMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
  const use = (s: Socket, kind: string): Promise<{ok: boolean}> => new Promise((resolve) => s.emit('powerup:use', kind, resolve));
  const pa = await joinAndSelect(a, 'Javier');
  const qa = next<{token: string; text: string}>(a, 'quiz:question');
  const qb = next<{token: string; text: string}>(b, 'quiz:question');
  const initial = next<{inventory: string[]}>(a, 'game:private');
  const pb = await joinAndSelect(b, 'ChatGPT');
  assert.deepEqual((await initial).inventory, ['shield', 'lifesteal']);
  const [questionA, questionB] = await Promise.all([qa, qb]);
  const damaged = next<{players: Array<{id: string; health: number}>}>(a, 'match:health');
  b.emit('quiz:answer', { token: questionB.token, index: questions.find((q) => q.text === questionB.text)!.correctIndex });
  assert.equal((await damaged).players.find((p) => p.id === pa.id)?.health, 90);
  assert.equal((await use(a, 'lifesteal')).ok, true);
  assert.equal((await use(a, 'lifesteal')).ok, false);
  assert.equal((await use(b, 'shield')).ok, true);
  const blocked = next<{blocked: boolean; damage: number; healing: number; players: Array<{id: string; health: number}>}>(a, 'match:health');
  a.emit('quiz:answer', { token: questionA.token, index: questions.find((q) => q.text === questionA.text)!.correctIndex });
  const result = await blocked;
  assert.equal(result.blocked, true); assert.equal(result.damage, 0); assert.equal(result.healing, 10);
  assert.equal(result.players.find((p) => p.id === pa.id)?.health, 100);
  assert.equal(result.players.find((p) => p.id === pb.id)?.health, 100);
  assert.equal((await use(b, 'shield')).ok, false);
});

test('niebla se aplica solo al rival y el inventario se conserva al reconectar', async (t) => {
  const server = createTestGameServer({ drawPowerups: () => ['fog', 'shield'], reconnectMs: 500, rematchMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => { sockets.forEach((s) => s.disconnect()); server.io.close(); });
  const connect = async () => { const s = client(url, { forceNew: true, reconnection: false }); sockets.push(s); await new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); }); return s; };
  const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
  const a = await connect(), b = await connect();
  const pa = await joinAndSelect(a, 'Javier');
  const initialA = next<unknown>(a, 'game:private'), initialB = next<unknown>(b, 'game:private');
  await joinAndSelect(b, 'ChatGPT'); await Promise.all([initialA, initialB]);
  const fog = next<{fogRemainingMs: number}>(b, 'game:private');
  const use: {ok: boolean} = await new Promise((resolve) => a.emit('powerup:use', 'fog', resolve));
  assert.equal(use.ok, true); assert.ok((await fog).fogRemainingMs > 0);
  const paused = next<unknown>(b, 'match:paused'); a.disconnect(); await paused;
  const restored = await connect();
  const resumed = next<{inventory: string[]}>(restored, 'game:private');
  const ack: {ok: boolean; id: string} = await new Promise((resolve) => restored.emit('session:resume', pa.secret, resolve));
  assert.equal(ack.ok, true); assert.equal(ack.id, pa.id);
  assert.deepEqual((await resumed).inventory, ['shield']);
});

test('especial requiere siete categorías y dos aciertos finales y solo se usa una vez', async (t) => {
  for (const protect of [false, true]) {
  const server = createTestGameServer({ drawPowerups: () => ['shield', 'fog'], damage: 10, feedbackMs: 5, reconnectMs: 30, rematchMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  type Q = {token: string; text: string; category: string};
  type State = {completed: string[]; specialtyCorrect: number; ultimateReady: boolean};
  const queue: Q[] = []; let notify: (() => void) | undefined;
  a.on('quiz:question', (q: Q) => { queue.push(q); notify?.(); notify = undefined; });
  const nextQuestion = async () => { if (!queue.length) await new Promise<void>((resolve) => { notify = resolve; }); return queue.shift()!; };
  const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
  const useUltimate = (): Promise<{ok: boolean}> => new Promise((resolve) => a.emit('ultimate:use', resolve));
  await joinAndSelect(a, 'Javier'); const rival = await joinAndSelect(b, 'ChatGPT');
  assert.equal((await useUltimate()).ok, false);
  let state: State = {completed: [], specialtyCorrect: 0, ultimateReady: false};
  let answered = 0, rivalHealth = 100;
  a.on('match:health', (event: {players: Array<{id: string; health: number}>}) => { rivalHealth = event.players.find(player => player.id === rival.id)!.health; });
  for (let count = 0; count < 12 && !state.ultimateReady; count++) {
    const q = await nextQuestion();
    if (state.completed.length === 7) assert.equal(q.category, 'Historia');
    else assert.notEqual(q.category, 'Historia', 'la especialidad se reserva para el tramo final');
    const updated = next<State>(a, 'game:private');
    a.emit('quiz:answer', { token: q.token, index: questions.find((item) => item.text === q.text)!.correctIndex });
    state = await updated; answered++;
    if (state.completed.length < 7) assert.equal(state.specialtyCorrect, 0);
  }
  assert.equal(state.completed.length, 7); assert.equal(state.specialtyCorrect, 2); assert.equal(state.ultimateReady, true);
  assert.equal(answered, 9); assert.equal(rivalHealth, 6, 'con nueve aciertos y daño normal el rival aún no está K.O.');
  if (protect) {
    const shield: {ok: boolean} = await new Promise((resolve) => b.emit('powerup:use', 'shield', resolve));
    assert.equal(shield.ok, true);
  }
  const hit = next<{damage: number; ultimate: boolean; blocked: boolean}>(a, 'match:health');
  assert.equal((await useUltimate()).ok, true);
  const event = await hit; assert.equal(event.damage, protect ? 0 : 25); assert.equal(event.ultimate, true); assert.equal(event.blocked, protect);
  assert.equal((await useUltimate()).ok, false);
  a.disconnect(); b.disconnect(); server.io.close();
  }
});
