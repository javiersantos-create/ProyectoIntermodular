import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';

test('la conexión de juego acepta el origen propio y rechaza páginas ajenas', async (t) => {
  const server = createGameServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const sockets: Socket[] = [];
  t.after(() => { sockets.forEach(socket => socket.disconnect()); server.io.close(); });
  const connect = (origin?: string) => new Promise<boolean>(resolve => {
    const socket = client(url, { forceNew: true, reconnection: false, timeout: 1500, extraHeaders: origin ? { Origin: origin } : {} });
    sockets.push(socket); socket.once('connect', () => resolve(true)); socket.once('connect_error', () => resolve(false));
  });
  assert.equal(await connect(url), true);
  assert.equal(await connect(), true);
  assert.equal(await connect('https://otro.example'), false);
  assert.equal(await connect('null'), false);
});
