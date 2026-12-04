import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import { questions } from '../src/questions';

const next = <T>(socket: Socket, event: string) => new Promise<T>((resolve) => socket.once(event, resolve));
const emit = <T>(socket: Socket, event: string, value: unknown): Promise<T> => new Promise((resolve) => socket.emit(event, value, resolve));
const select = (socket: Socket, character = 'atlas') => emit<{ok: boolean}>(socket, 'character:select', character);

test('modo IA ofrece tres niveles y aísla a otros jugadores en su propia sala', async (t) => {
  for (const [level, label] of [['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil']]) {
    const server = createGameServer({ botDelayMs: 200, reconnectMs: 20, rematchMs: 20 });
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}`;
    const a = client(url), outsider = client(url, { forceNew: true });
    t.after(() => { a.disconnect(); outsider.disconnect(); server.io.close(); });
    await Promise.all([a, outsider].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
    const invalid = await emit<{ok: boolean}>(a, 'join', {name: 'Javier', mode: 'bot', botLevel: 'imposible'});
    assert.equal(invalid.ok, false);
    const joined = await emit<{ok: boolean; id: string}>(a, 'join', {name: `Rival IA · ${label}`, mode: 'bot', botLevel: level});
    assert.equal(joined.ok, true);
    const outsiderJoin = await emit<{ok: boolean; id: string}>(outsider, 'join', 'Tercero'); assert.equal(outsiderJoin.ok, true);
    const start = next<{players: Array<{id: string; name: string; isBot: boolean; connected: boolean; characterId: string}>}>(a, 'match:started');
    assert.equal((await select(a)).ok, true);
    const state = await start, bot = state.players.find((p) => p.isBot)!;
    const leaveDuringMatch: {ok: boolean} = await new Promise((resolve) => a.emit('lobby:leave', resolve));
    assert.equal(leaveDuringMatch.ok, false);
    assert.ok(bot.connected); assert.ok(bot.name.includes(label)); assert.ok(bot.characterId);
    assert.notEqual(bot.name, state.players.find((p) => p.id === joined.id)?.name);
    assert.ok(!state.players.some((p) => p.id === outsiderJoin.id));
    a.disconnect(); outsider.disconnect(); server.io.close();
  }
});

test('cancelar antes de empezar libera la sala y elimina al rival IA', async (t) => {
  const server = createGameServer({ offerMs: 70, reconnectMs: 20, rematchMs: 20 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  assert.equal((await emit<{ok: boolean}>(a, 'join', {name: 'Javier', mode: 'bot', botLevel: 'normal'})).ok, true);
  assert.equal((await emit<{ok: boolean}>(b, 'join', 'Xavier')).ok, true);
  const left: {ok: boolean} = await new Promise((resolve) => a.emit('lobby:leave', resolve));
  assert.equal(left.ok, true);
  assert.equal((await emit<{ok: boolean}>(a, 'join', 'Javier')).ok, true);
});

test('rival IA responde, usa escudo y acepta revancha tras el K.O.', async (t) => {
  const server = createGameServer({ damage: 100, botAccuracy: 100, botDelayMs: 50, reconnectMs: 30, rematchMs: 200, drawPowerups: () => ['shield', 'lifesteal'] });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const a = client(`http://127.0.0.1:${address.port}`);
  t.after(() => { a.disconnect(); server.io.close(); });
  await new Promise<void>((resolve, reject) => { a.once('connect', resolve); a.once('connect_error', reject); });
  const joined = await emit<{ok: boolean; id: string}>(a, 'join', {name: 'Javier', mode: 'bot', botLevel: 'normal'});
  const start = next<{players: Array<{id: string; isBot: boolean}>}>(a, 'match:started');
  const shield = next<{playerId: string; kind: string}>(a, 'game:effect');
  const end = next<{reason: string; winnerId: string}>(a, 'match:finished');
  assert.equal((await select(a)).ok, true);
  const bot = (await start).players.find((p) => p.isBot)!;
  const effect = await shield; assert.equal(effect.playerId, bot.id); assert.equal(effect.kind, 'shield');
  const result = await end; assert.equal(result.reason, 'ko'); assert.equal(result.winnerId, bot.id); assert.notEqual(result.winnerId, joined.id);
  const restarted = next<{players: Array<{health: number; isBot: boolean}>}>(a, 'match:started');
  const accepted: {ok: boolean} = await new Promise((resolve) => a.emit('rematch:accept', resolve));
  assert.equal(accepted.ok, true);
  const rematch = await restarted; assert.deepEqual(rematch.players.map((p) => p.health), [100, 100]);
  assert.equal(rematch.players.filter((p) => p.isBot).length, 1);
});

test('la IA lanza el especial cuando completa su carga', { timeout: 5000 }, async (t) => {
  const server = createGameServer({ damage: 0, botAccuracy: 100, botDelayMs: 5, feedbackMs: 5, questionMs: 1000, matchMs: 4000, reconnectMs: 20, rematchMs: 20, drawPowerups: () => ['fog', 'lifesteal'] });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const a = client(`http://127.0.0.1:${address.port}`);
  t.after(() => { a.disconnect(); server.io.close(); });
  await new Promise<void>((resolve, reject) => { a.once('connect', resolve); a.once('connect_error', reject); });
  const joined = await emit<{id: string}>(a, 'join', {name: 'Javier', mode: 'bot', botLevel: 'hard'});
  const start = next<{players: Array<{id: string; isBot: boolean}>}>(a, 'match:started');
  const ultimate = new Promise<{attackerId: string; damage: number}>(resolve => a.on('match:health', (event) => { if (event.ultimate) resolve(event); }));
  await select(a); const bot = (await start).players.find((p) => p.isBot)!;
  const result = await ultimate; assert.equal(result.attackerId, bot.id); assert.notEqual(result.attackerId, joined.id); assert.equal(result.damage, 25);
});

test('reconexión contra IA conserva la sesión y pausa al rival durante la ausencia', async (t) => {
  const server = createGameServer({ botDelayMs: 80, botAccuracy: 100, reconnectMs: 500, rematchMs: 30 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => { sockets.forEach((s) => s.disconnect()); server.io.close(); });
  const connect = async () => { const s = client(url, { forceNew: true, reconnection: false }); sockets.push(s); await new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); }); return s; };
  const a = await connect();
  const joined = await emit<{id: string; secret: string}>(a, 'join', {name: 'Javier', mode: 'bot', botLevel: 'easy'});
  const start = next<{players: Array<{id: string; isBot: boolean}>}>(a, 'match:started'); await select(a);
  const botId = (await start).players.find((p) => p.isBot)!.id;
  a.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 150));
  const restored = await connect();
  const resumed = next<{players: Array<{id: string; health: number}>}>(restored, 'match:resumed');
  const ack = await emit<{ok: boolean; id: string}>(restored, 'session:resume', joined.secret);
  assert.equal(ack.ok, true); assert.equal(ack.id, joined.id);
  const state = await resumed;
  assert.equal(state.players.find((p) => p.id === joined.id)?.health, 100);
  assert.ok(state.players.some((p) => p.id === botId));
});

test('el escudo de la IA bloquea el siguiente acierto del jugador', async (t) => {
  const server = createGameServer({ botDelayMs: 1000, reconnectMs: 20, rematchMs: 20, drawPowerups: () => ['shield', 'lifesteal'] });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const a = client(`http://127.0.0.1:${address.port}`);
  t.after(() => { a.disconnect(); server.io.close(); });
  await new Promise<void>((resolve, reject) => { a.once('connect', resolve); a.once('connect_error', reject); });
  await emit(a, 'join', {name: 'Javier', mode: 'bot', botLevel: 'normal'});
  const question = next<{token: string; text: string; options: string[]}>(a, 'quiz:question');
  const activated = next<{kind: string}>(a, 'game:effect');
  await select(a);
  const q = await question; assert.equal((await activated).kind, 'shield');
  const original = questions.find((item) => item.text === q.text)!;
  const hit = next<{blocked: boolean; damage: number}>(a, 'match:health');
  a.emit('quiz:answer', {token: q.token, index: q.options.indexOf(original.options[original.correctIndex])});
  const result = await hit; assert.equal(result.blocked, true); assert.equal(result.damage, 0);
});

test('ofrece IA solo después del plazo y la acepta en la sala de espera', async (t) => {
  const server = createGameServer({ offerMs: 70, botDelayMs: 500, reconnectMs: 20, rematchMs: 20 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const a = client(`http://127.0.0.1:${address.port}`);
  t.after(() => { a.disconnect(); server.io.close(); });
  await new Promise<void>((resolve, reject) => { a.once('connect', resolve); a.once('connect_error', reject); });
  await emit(a, 'join', 'Javier');
  const offer = next<unknown>(a, 'match:offer-bot'); await select(a);
  assert.equal((await emit<{ok: boolean}>(a, 'bot:offer:accept', 'normal')).ok, false);
  await offer;
  assert.equal((await emit<{ok: boolean}>(a, 'bot:offer:accept', 'invalido')).ok, false);
  const start = next<{players: Array<{isBot: boolean}>}>(a, 'match:started');
  assert.equal((await emit<{ok: boolean}>(a, 'bot:offer:accept', 'hard')).ok, true);
  assert.equal((await start).players.filter((p) => p.isBot).length, 1);
});

test('la oferta de IA se cancela si llega otra persona', async (t) => {
  const server = createGameServer({ offerMs: 200, reconnectMs: 20, rematchMs: 20 });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, a = client(url), b = client(url, { forceNew: true });
  t.after(() => { a.disconnect(); b.disconnect(); server.io.close(); });
  await Promise.all([a, b].map((s) => new Promise<void>((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
  await emit(a, 'join', 'Javier'); await select(a);
  const cancelled = next<unknown>(a, 'match:offer-cancelled');
  await emit(b, 'join', 'Xavier'); await cancelled;
  assert.equal((await emit<{ok: boolean}>(a, 'bot:offer:accept', 'normal')).ok, false);
});
