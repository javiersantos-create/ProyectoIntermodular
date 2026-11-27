import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import { questions } from '../src/questions';

test('sala limita a dos jugadores y valida nombres', async (t) => {
  const server = createGameServer({ reconnectMs: 30, rematchMs: 30 });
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
  const join = (s: Socket, name: string): Promise<{ok: boolean; id?: string}> => new Promise((resolve) => s.emit('join', name, resolve));
  const first = await join(a, 'Javier'); assert.equal(first.ok, true); assert.ok(first.id);
  assert.equal((await join(b, 'javier')).ok, false);
  const second = await join(b, 'Xavier'); assert.equal(second.ok, true); assert.notEqual(second.id, first.id);
  assert.equal((await join(c, 'Tercero')).ok, false);
  const closed = new Promise<void>((resolve) => a.once('session:closed', resolve));
  b.disconnect();
  await closed;
  assert.equal((await join(c, 'Tercero')).ok, true);
});

test('preguntas independientes: acierto, fallo y tiempo agotado', async (t) => {
  const server = createGameServer({ questionMs: 300, feedbackMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = (s: Socket, name: string): Promise<{ok: boolean}> => new Promise((resolve) => s.emit('join', name, resolve));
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
  const server = createGameServer({ damage: 100, feedbackMs: 20 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = (s: Socket, name: string): Promise<{id: string}> => new Promise((resolve) => s.emit('join', name, resolve));
  const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
  const playerA = await join(a, 'Javier');
  const questionPromise = next<{token: string; text: string; durationMs: number}>(a, 'quiz:question');
  const started = next<{players: Array<{health: number}>}>(a, 'match:started');
  const playerB = await join(b, 'ChatGPT');
  assert.deepEqual((await started).players.map((p) => p.health), [100, 100]);
  const question = await questionPromise;
  assert.equal(question.durationMs, 10_000, 'el tiempo por defecto debe ser de 10 segundos');
  const resultA = next<{winnerId: string; reason: string; players: Array<{id: string; health: number}>}>(a, 'match:finished');
  const resultB = next<{winnerId: string; reason: string}>(b, 'match:finished');
  a.emit('quiz:answer', {token: question.token, index: questions.find((q) => q.text === question.text)!.correctIndex});
  const [endA, endB] = await Promise.all([resultA, resultB]);
  assert.equal(endA.reason, 'ko'); assert.equal(endA.winnerId, playerA.id); assert.equal(endB.winnerId, playerA.id);
  assert.equal(endA.players.find((p) => p.id === playerB.id)?.health, 0);
});

test('al terminar el tiempo gana quien conserva más vida y se reconoce el empate', async (t) => {
  for (const doDamage of [false, true]) {
    const server = createGameServer({ matchMs: 150, questionMs: 1000, feedbackMs: 1000 });
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}`;
    const a = client(url), b = client(url, { forceNew: true });
    t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
    await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
    const join = (s: Socket, name: string): Promise<{id: string}> => new Promise((resolve) => s.emit('join', name, resolve));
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
  const server = createGameServer({ reconnectMs: 500, matchMs: 5000 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => { sockets.forEach((s) => s.disconnect()); server.io.close(); });
  const connect = async () => { const s = client(url, { forceNew: true, reconnection: false }); sockets.push(s); await new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); }); return s; };
  const next = <T>(s: Socket, e: string) => new Promise<T>((resolve) => s.once(e, resolve));
  const join = (s: Socket, name: string): Promise<{id: string; secret: string}> => new Promise((resolve) => s.emit('join', name, resolve));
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
  const server = createGameServer({ reconnectMs: 60, rematchMs: 70 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = (s: Socket, n: string): Promise<{id: string; secret: string}> => new Promise((resolve) => s.emit('join', n, resolve));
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
  const server = createGameServer({ damage: 100, rematchMs: 500 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  const join = (s: Socket, n: string): Promise<unknown> => new Promise((resolve) => s.emit('join', n, resolve));
  const next = <T>(s: Socket, e: string) => new Promise<T>((resolve) => s.once(e, resolve));
  await join(a, 'Javier'); const qPromise = next<{token: string; text: string}>(a, 'quiz:question');
  await join(b, 'ChatGPT'); const q = await qPromise;
  const endA = next<unknown>(a, 'match:finished'), endB = next<unknown>(b, 'match:finished');
  a.emit('quiz:answer', {token: q.token, index: questions.find((item) => item.text === q.text)!.correctIndex});
  await Promise.all([endA, endB]);
  let restarted = 0; a.on('match:started', () => restarted++);
  const accept = (s: Socket): Promise<{ok: boolean}> => new Promise((resolve) => s.emit('rematch:accept', resolve));
  assert.equal((await accept(a)).ok, true); assert.equal((await accept(a)).ok, true);
  assert.equal(restarted, 0);
  const start = next<{players: Array<{health: number}>}>(a, 'match:started');
  assert.equal((await accept(b)).ok, true);
  assert.deepEqual((await start).players.map((p) => p.health), [100, 100]);
});
