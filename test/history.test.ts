import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import { questions } from '../src/questions';

test('el resultado se guarda solo en la cuenta autenticada y su historial es privado', async (t) => {
  const server = createGameServer({ damage: 100, drawPowerups: () => ['lifesteal', 'fog'], botDelayMs: 9000, orderAnswers: answers => [...answers] });
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => { sockets.forEach(s => s.disconnect()); server.io.close(); });
  const register = async (username: string) => {
    const response = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'contraseña segura 123' }) });
    assert.equal(response.status, 201); return response.headers.get('set-cookie')!.split(';')[0];
  };
  const alice = await register('alicia'), bob = await register('benito');
  assert.equal((await fetch(`${url}/api/auth/history`)).status, 401);
  const socket = client(url, { forceNew: true, extraHeaders: { cookie: alice } }); sockets.push(socket);
  await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
  const joined = await new Promise<{ok: boolean}>(resolve => socket.emit('join', { name: 'falso', accountId: 'falso', mode: 'bot' }, resolve)); assert.equal(joined.ok, true);
  const question = new Promise<{token: string; text: string}>(resolve => socket.once('quiz:question', resolve));
  const selected = await new Promise<{ok: boolean}>(resolve => socket.emit('character:select', 'valeria', resolve)); assert.equal(selected.ok, true);
  const q = await question, finished = new Promise<{historySaved: boolean}>(resolve => socket.once('match:finished', resolve));
  socket.emit('quiz:answer', { token: q.token, index: questions.find(item => item.text === q.text)!.correctIndex });
  assert.equal((await finished).historySaved, true);
  const get = async (cookie: string) => (await (await fetch(`${url}/api/auth/history`, { headers: { cookie } })).json()) as {matches: Array<{outcome: string; mode: string; correct: number; damageDealt: number}>};
  const history = await get(alice); assert.equal(history.matches.length, 1);
  assert.equal(history.matches[0].outcome, 'win'); assert.equal(history.matches[0].mode, 'bot');
  assert.equal(history.matches[0].correct, 1); assert.equal(history.matches[0].damageDealt, 100);
  assert.deepEqual((await get(bob)).matches, []);
  const filtered = await fetch(`${url}/api/auth/history?mode=human&outcome=win`, { headers: { cookie: alice } });
  const filteredBody = await filtered.json() as {matches: unknown[]; summary: {total: number; wins: number}};
  assert.deepEqual(filteredBody.matches, []); assert.equal(filteredBody.summary.total, 1); assert.equal(filteredBody.summary.wins, 1);
  assert.equal((await fetch(`${url}/api/auth/history?mode=desconocido`, { headers: { cookie: alice } })).status, 400);
  assert.equal((await fetch(`${url}/api/auth/history?mode=bot&mode=human`, { headers: { cookie: alice } })).status, 400);
  await fetch(`${url}/api/auth/logout`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: alice }, body: '{}' });
  assert.equal((await fetch(`${url}/api/auth/history`, { headers: { cookie: alice } })).status, 401);
});

test('dos cuentas reciben resultados opuestos de la misma partida sin duplicados', async (t) => {
  const server = createGameServer({ damage: 100, drawPowerups: () => ['lifesteal', 'fog'], orderAnswers: answers => [...answers] });
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => { sockets.forEach(s => s.disconnect()); server.io.close(); });
  const enter = async (username: string) => {
    const response = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'contraseña segura 123' }) });
    assert.equal(response.status, 201); const cookie = response.headers.get('set-cookie')!.split(';')[0];
    const socket = client(url, { forceNew: true, extraHeaders: { cookie } }); sockets.push(socket);
    await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    const joined = await new Promise<{ok: boolean}>(resolve => socket.emit('join', { name: 'no-importa', mode: 'online' }, resolve)); assert.equal(joined.ok, true);
    return { socket, cookie };
  };
  const a = await enter('jugadora'), b = await enter('jugadorb');
  const qPromise = new Promise<{token: string; text: string}>(resolve => a.socket.once('quiz:question', resolve));
  for (const player of [a, b]) {
    const selected = await new Promise<{ok: boolean}>(resolve => player.socket.emit('character:select', 'valeria', resolve)); assert.equal(selected.ok, true);
  }
  const q = await qPromise, ended = new Promise<unknown>(resolve => a.socket.once('match:finished', resolve));
  a.socket.emit('quiz:answer', { token: q.token, index: questions.find(item => item.text === q.text)!.correctIndex });
  await ended;
  const get = async (cookie: string) => (await (await fetch(`${url}/api/auth/history`, { headers: { cookie } })).json()) as {matches: Array<{outcome: string; mode: string}>};
  const winner = (await get(a.cookie)).matches, loser = (await get(b.cookie)).matches;
  assert.equal(winner.length, 1); assert.equal(loser.length, 1);
  assert.equal(winner[0].outcome, 'win'); assert.equal(loser[0].outcome, 'loss');
  assert.equal(winner[0].mode, 'human'); assert.equal(loser[0].mode, 'human');
});
