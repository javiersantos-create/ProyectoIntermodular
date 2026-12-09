import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';

test('cerrar el servidor con una partida activa cancela temporizadores antes de cerrar la base', async (t) => {
  const server = createGameServer({ reconnectMs: 60, rematchMs: 60, botDelayMs: 9000 });
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const response = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'testcierre', password: 'contraseña segura 123' }) });
  assert.equal(response.status, 201);
  const cookie = response.headers.get('set-cookie')!.split(';')[0];
  const socket: Socket = client(url, { forceNew: true, reconnection: false, extraHeaders: { cookie } });
  t.after(() => socket.disconnect());
  await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
  const joined = await new Promise<{ok: boolean}>(resolve => socket.emit('join', { name: 'test', mode: 'bot' }, resolve)); assert.equal(joined.ok, true);
  const started = new Promise<void>(resolve => socket.once('match:started', () => resolve()));
  const selected = await new Promise<{ok: boolean}>(resolve => socket.emit('character:select', 'valeria', resolve)); assert.equal(selected.ok, true); await started;
  const errors: string[] = [], originalError = console.error;
  console.error = (...args: unknown[]) => { errors.push(args.map(String).join(' ')); };
  t.after(() => { console.error = originalError; });
  await new Promise<void>(resolve => server.io.close(() => resolve()));
  await new Promise(resolve => setTimeout(resolve, 220));
  assert.deepEqual(errors, []);
});

test('el cierre limpia temporizadores de varias salas independientes', async (t) => {
  const server = createGameServer({ reconnectMs: 60, rematchMs: 60, botDelayMs: 9000 });
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`, sockets: Socket[] = [];
  t.after(() => sockets.forEach(socket => socket.disconnect()));
  for (const username of ['cierrealfa', 'cierrebravo']) {
    const response = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'contraseña segura 123' }) });
    assert.equal(response.status, 201);
    const cookie = response.headers.get('set-cookie')!.split(';')[0];
    const socket = client(url, { forceNew: true, reconnection: false, extraHeaders: { cookie } }); sockets.push(socket);
    await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    const joined = await new Promise<{ok: boolean}>(resolve => socket.emit('join', { name: username, mode: 'bot' }, resolve)); assert.equal(joined.ok, true);
    const started = new Promise<void>(resolve => socket.once('match:started', () => resolve()));
    const selected = await new Promise<{ok: boolean}>(resolve => socket.emit('character:select', 'valeria', resolve)); assert.equal(selected.ok, true); await started;
  }
  const errors: string[] = [], originalError = console.error;
  console.error = (...args: unknown[]) => { errors.push(args.map(String).join(' ')); };
  t.after(() => { console.error = originalError; });
  await new Promise<void>(resolve => server.io.close(() => resolve()));
  await new Promise(resolve => setTimeout(resolve, 220));
  assert.deepEqual(errors, []);
});
