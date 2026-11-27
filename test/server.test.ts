import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import { questions } from '../src/questions';

test('sala limita a dos jugadores y valida nombres', async (t) => {
  const server = createGameServer();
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
  assert.equal((await join(a, 'Javier')).id, a.id);
  assert.equal((await join(b, 'javier')).ok, false);
  assert.equal((await join(b, 'Xavier')).id, b.id);
  assert.equal((await join(c, 'Tercero')).ok, false);
  const updated = new Promise<Array<{id: string; name: string}>>((resolve) => a.once('players', resolve));
  b.disconnect();
  assert.deepEqual((await updated).map((p) => p.name), ['Javier']);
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
  const join = (s: Socket, name: string): Promise<unknown> => new Promise((resolve) => s.emit('join', name, resolve));
  const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
  await join(a, 'Javier');
  const questionPromise = next<{token: string; text: string}>(a, 'quiz:question');
  const started = next<{players: Array<{health: number}>}>(a, 'match:started');
  await join(b, 'ChatGPT');
  assert.deepEqual((await started).players.map((p) => p.health), [100, 100]);
  const question = await questionPromise;
  const resultA = next<{winnerId: string; reason: string; players: Array<{id: string; health: number}>}>(a, 'match:finished');
  const resultB = next<{winnerId: string; reason: string}>(b, 'match:finished');
  a.emit('quiz:answer', {token: question.token, index: questions.find((q) => q.text === question.text)!.correctIndex});
  const [endA, endB] = await Promise.all([resultA, resultB]);
  assert.equal(endA.reason, 'ko'); assert.equal(endA.winnerId, a.id); assert.equal(endB.winnerId, a.id);
  assert.equal(endA.players.find((p) => p.id === b.id)?.health, 0);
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
    const join = (s: Socket, name: string): Promise<unknown> => new Promise((resolve) => s.emit('join', name, resolve));
    const next = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
    await join(a, 'Javier');
    const question = next<{token: string; text: string}>(a, 'quiz:question');
    const ended = next<{winnerId: string | null; reason: string}>(a, 'match:finished');
    await join(b, 'ChatGPT');
    const q = await question;
    if (doDamage) a.emit('quiz:answer', { token: q.token, index: questions.find((item) => item.text === q.text)!.correctIndex });
    const result = await ended;
    assert.equal(result.reason, 'time');
    assert.equal(result.winnerId, doDamage ? a.id : null);
    a.disconnect(); b.disconnect(); server.io.close();
  }
});
