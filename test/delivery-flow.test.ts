import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connectClient, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import { questions } from '../src/questions';

type Player = { id: string; name: string; health: number; streak: number };
type VisibleQuestion = { token: string; text: string; options: string[] };
type Join = { ok: boolean; id: string; secret: string; roomCode: string };
const next = <T>(socket: Socket, event: string) => new Promise<T>(resolve => socket.once(event, resolve));
const emit = <T>(socket: Socket, event: string, ...args: unknown[]) => new Promise<T>((resolve, reject) => {
  socket.timeout(1500).emit(event, ...args, (error: Error | null, result: T) => error ? reject(error) : resolve(result));
});

test('dos cuentas completan sala privada, espera, reconexión, combate, historial y revancha', { timeout: 10000 }, async (t) => {
  // El daño se aumenta solo en esta prueba para terminar sin esperar una partida completa.
  const server = createGameServer({ damage: 100, orderAnswers: answers => [...answers] });
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => { sockets.forEach(socket => socket.disconnect()); server.io.close(); });
  const register = (username: string) => fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'clave de prueba segura' }) });
  const first = await register('alicia'), second = await register('bruno');
  assert.equal(first.status, 201); assert.equal(second.status, 201);
  assert.equal((await register('ALICIA')).status, 400);
  const cookieA = first.headers.get('set-cookie')!.split(';')[0], cookieB = second.headers.get('set-cookie')!.split(';')[0];
  const connect = async (cookie: string) => {
    const socket = connectClient(url, { forceNew: true, extraHeaders: { cookie } }); sockets.push(socket);
    await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    return socket;
  };
  const a = await connect(cookieA), b = await connect(cookieB);
  const created = await emit<Join>(a, 'join', { name: 'falso', mode: 'private-create' }); assert.equal(created.ok, true);
  const joined = await emit<Join>(b, 'join', { name: 'falso', mode: 'private-join', code: created.roomCode }); assert.equal(joined.ok, true);
  assert.notEqual(created.id, joined.id); assert.equal(joined.roomCode, created.roomCode);
  const warmup = await emit<{ok: boolean; question: VisibleQuestion}>(a, 'warmup:next'); assert.equal(warmup.ok, true);
  const source = questions.find(q => q.text === warmup.question.text); assert.ok(source);
  const warmupResult = await emit<{ok: boolean; outcome: string}>(a, 'warmup:answer', { token: warmup.question.token, index: warmup.question.options.indexOf(source.options[source.correctIndex]) });
  assert.equal(warmupResult.outcome, 'correct');
  const started = next<{players: Player[]}>(a, 'match:started'), question = next<VisibleQuestion>(a, 'quiz:question');
  assert.equal((await emit<{ok: boolean}>(a, 'character:select', 'valeria')).ok, true);
  assert.equal((await emit<{ok: boolean}>(b, 'character:select', 'atlas')).ok, true);
  const start = await started;
  assert.deepEqual(start.players.map(p => p.name), ['@alicia', '@bruno']);
  assert.deepEqual(start.players.map(p => [p.health, p.streak]), [[100, 0], [100, 0]]);
  await question;
  const paused = next<unknown>(b, 'match:paused'); a.disconnect(); await paused;
  const a2 = await connect(cookieA);
  const resumed = next<{players: Player[]}>(a2, 'match:resumed'), resumedQuestion = next<VisibleQuestion>(a2, 'quiz:question');
  const recovered = await emit<{ok: boolean; id: string; roomCode: string}>(a2, 'session:resume', created.secret);
  assert.equal(recovered.ok, true); assert.equal(recovered.id, created.id); assert.equal(recovered.roomCode, created.roomCode);
  assert.deepEqual((await resumed).players.map(p => [p.id, p.health]), [[created.id, 100], [joined.id, 100]]);
  const q = await resumedQuestion, original = questions.find(item => item.text === q.text); assert.ok(original);
  const finishedA = next<{winnerId: string; historySaved: boolean; rematchAllowed: boolean}>(a2, 'match:finished');
  const finishedB = next<{winnerId: string}>(b, 'match:finished');
  a2.emit('quiz:answer', { token: q.token, index: q.options.indexOf(original.options[original.correctIndex]) });
  const [endA, endB] = await Promise.all([finishedA, finishedB]);
  assert.equal(endA.winnerId, created.id); assert.equal(endB.winnerId, created.id);
  assert.equal(endA.historySaved, true); assert.equal(endA.rematchAllowed, true);
  const history = async (cookie: string) => {
    const response = await fetch(`${url}/api/auth/history`, { headers: { cookie } }); assert.equal(response.status, 200);
    return await response.json() as { matches: Array<{ outcome: string; mode: string; correct: number }> };
  };
  const historyA = await history(cookieA), historyB = await history(cookieB);
  assert.equal(historyA.matches.length, 1); assert.equal(historyA.matches[0].outcome, 'win');
  assert.equal(historyA.matches[0].mode, 'human'); assert.equal(historyA.matches[0].correct, 1);
  assert.equal(historyB.matches.length, 1); assert.equal(historyB.matches[0].outcome, 'loss');
  const restartedA = next<{players: Player[]}>(a2, 'match:started'), restartedB = next<{players: Player[]}>(b, 'match:started');
  assert.equal((await emit<{ok: boolean}>(a2, 'rematch:accept')).ok, true);
  assert.equal((await emit<{ok: boolean}>(b, 'rematch:accept')).ok, true);
  const [restartA, restartB] = await Promise.all([restartedA, restartedB]);
  assert.deepEqual(restartA.players.map(p => [p.id, p.health, p.streak]), [[created.id, 100, 0], [joined.id, 100, 0]]);
  assert.deepEqual(restartB.players.map(p => p.id), [created.id, joined.id]);
  assert.equal((await history(cookieA)).matches.length, 1);
});
