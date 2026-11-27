import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';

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
