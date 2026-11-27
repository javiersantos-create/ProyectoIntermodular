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
