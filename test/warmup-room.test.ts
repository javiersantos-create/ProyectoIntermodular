import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import { questions } from '../src/questions';

type Visible = { token: string; text: string; options: string[]; durationMs: number };
const emit = <T>(socket: Socket, event: string, ...args: unknown[]) => new Promise<T>((resolve, reject) => {
  socket.timeout(1500).emit(event, ...args, (error: Error | null, result: T) => error ? reject(error) : resolve(result));
});

test('la trivia de espera es privada y se invalida al empezar el combate', { timeout: 5000 }, async (t) => {
  const server = createGameServer({ orderAnswers: answers => [...answers] });
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map(socket => new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); })));
  const room = await emit<{ok: boolean; roomCode: string}>(a, 'join', { name: 'Javier', mode: 'private-create' }); assert.equal(room.ok, true);
  assert.equal((await emit<{ok: boolean}>(b, 'join', { name: 'Xavier', mode: 'private-join', code: room.roomCode })).ok, true);
  const one = await emit<{ok: boolean; question: Visible}>(a, 'warmup:next');
  const two = await emit<{ok: boolean; question: Visible}>(b, 'warmup:next');
  assert.equal(one.ok, true); assert.equal(two.ok, true); assert.equal(one.question.durationMs, 10000);
  assert.equal('correctIndex' in one.question, false); assert.notEqual(one.question.token, two.question.token);
  assert.equal((await emit<{ok: boolean}>(a, 'warmup:next')).ok, false);
  assert.equal((await emit<{ok: boolean}>(b, 'warmup:answer', { token: one.question.token, index: 0 })).ok, false);
  const original = questions.find(question => question.text === two.question.text)!;
  const answer = await emit<{ok: boolean; outcome: string}>(b, 'warmup:answer', { token: two.question.token, index: two.question.options.indexOf(original.options[original.correctIndex]) });
  assert.equal(answer.ok, true); assert.equal(answer.outcome, 'correct');
  assert.equal((await emit<{ok: boolean}>(b, 'warmup:answer', { token: two.question.token, index: 0 })).ok, false);
  const started = new Promise<{players: Array<{health: number; streak: number}>}>(resolve => a.once('match:started', resolve));
  assert.equal((await emit<{ok: boolean}>(a, 'character:select', 'valeria')).ok, true);
  assert.equal((await emit<{ok: boolean}>(b, 'character:select', 'atlas')).ok, true);
  const state = await started;
  assert.deepEqual(state.players.map(player => [player.health, player.streak]), [[100, 0], [100, 0]]);
  assert.equal((await emit<{ok: boolean}>(a, 'warmup:answer', { token: one.question.token, index: 0 })).ok, false);
  assert.equal((await emit<{ok: boolean}>(b, 'warmup:next')).ok, false);
});

test('salir de la sala descarta la pregunta de espera anterior', { timeout: 5000 }, async (t) => {
  const server = createGameServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const socket = client(`http://127.0.0.1:${address.port}`);
  t.after(() => { socket.disconnect(); server.io.close(); });
  await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
  assert.equal((await emit<{ok: boolean}>(socket, 'join', 'Javier')).ok, true);
  const previous = await emit<{ok: boolean; question: Visible}>(socket, 'warmup:next'); assert.equal(previous.ok, true);
  assert.equal((await emit<{ok: boolean}>(socket, 'lobby:leave')).ok, true);
  assert.equal((await emit<{ok: boolean}>(socket, 'join', 'Javier')).ok, true);
  assert.equal((await emit<{ok: boolean}>(socket, 'warmup:answer', { token: previous.question.token, index: 0 })).ok, false);
  assert.equal((await emit<{ok: boolean}>(socket, 'warmup:next')).ok, true);
});
