import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as client, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';

test('cuentas registradas reservan el nombre y la sesión identifica al jugador', async (t) => {
  const server = createGameServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const sockets: Socket[] = [];
  t.after(() => { sockets.forEach(s => s.disconnect()); server.io.close(); });
  const post = (route: string, data: object, cookie?: string, origin?: string) => fetch(`${url}/api/auth/${route}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) }, body: JSON.stringify(data) });
  assert.equal((await post('register', { username: 'javier', password: 'contraseña segura' }, undefined, 'https://otro.example')).status, 403);
  const registered = await post('register', { username: '@Javier', password: 'contraseña segura' });
  assert.equal(registered.status, 201);
  const cookie = registered.headers.get('set-cookie')!;
  assert.match(cookie, /HttpOnly/i); assert.match(cookie, /SameSite=Strict/i);
  assert.equal((await post('register', { username: 'JAVIER', password: 'otra contraseña segura' })).status, 400);
  assert.equal((await post('login', { username: 'javier', password: 'incorrecta' })).status, 401);
  const user = await (await fetch(`${url}/api/auth/me`, { headers: { cookie } })).json() as {user: {username: string}};
  assert.equal(user.user.username, 'javier');
  const connect = async (authCookie?: string) => {
    const socket = client(url, { forceNew: true, extraHeaders: authCookie ? { cookie: authCookie } : {} }); sockets.push(socket);
    await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); }); return socket;
  };
  const guest = await connect();
  const join = (socket: Socket, name: string): Promise<{ok: boolean; error?: string}> => new Promise(resolve => socket.emit('join', name, resolve));
  assert.equal((await join(guest, 'JAVIER')).ok, false);
  assert.equal((await join(guest, '@otro')).ok, false);
  const authenticated = await connect(cookie);
  const players = new Promise<Array<{name: string}>>(resolve => authenticated.once('players', resolve));
  assert.equal((await join(authenticated, 'nombre falsificado')).ok, true);
  assert.equal((await players)[0].name, '@javier');
  assert.equal((await post('logout', {}, cookie)).status, 200);
  assert.equal(((await (await fetch(`${url}/api/auth/me`, { headers: { cookie } })).json()) as {user: unknown}).user, null);
  const expiredSocket = await connect(cookie);
  assert.equal((await join(expiredSocket, '@javier')).ok, false);
});

test('la API limita intentos y exige JSON para acciones de sesión', async (t) => {
  const server = createGameServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  t.after(() => server.io.close());
  assert.equal((await fetch(`${url}/api/auth/logout`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415);
  const attempt = () => fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  for (let i = 0; i < 20; i++) assert.equal((await attempt()).status, 401);
  assert.equal((await attempt()).status, 429);
});

test('acceso por correo crea una sesión y rechaza duplicados y contraseñas incorrectas', async (t) => {
  const server = createGameServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  t.after(() => server.io.close());
  const post = (route: string, data: object) => fetch(`${url}/api/auth/email/${route}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const registered = await post('register', { username: 'testcorreo', email: 'Prueba@Example.com', password: 'contraseña segura 123' });
  assert.equal(registered.status, 201);
  const cookie = registered.headers.get('set-cookie')!;
  const me = await (await fetch(`${url}/api/auth/me`, { headers: { cookie } })).json() as {user: {username: string}};
  assert.equal(me.user.username, 'testcorreo');
  assert.equal((await post('register', { username: 'otro', email: 'prueba@example.com', password: 'contraseña segura 123' })).status, 400);
  assert.equal((await post('login', { email: 'prueba@example.com', password: 'contraseña incorrecta' })).status, 401);
  assert.equal((await post('login', { email: 'PRUEBA@example.com', password: 'contraseña segura 123' })).status, 200);
});

test('las cookies solo confían en HTTPS reenviado cuando se habilita el proxy local', async (t) => {
  const direct = createGameServer({ enforceGuestTrial: true });
  const proxied = createGameServer({ enforceGuestTrial: true, trustLoopbackProxy: true });
  await Promise.all([new Promise<void>(resolve => direct.httpServer.listen(0, '127.0.0.1', resolve)), new Promise<void>(resolve => proxied.httpServer.listen(0, '127.0.0.1', resolve))]);
  t.after(() => { direct.io.close(); proxied.io.close(); });
  const request = async (server: typeof direct, proto: string) => {
    const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
    return fetch(`http://127.0.0.1:${address.port}/api/auth/me`, { headers: { 'x-forwarded-proto': proto } });
  };
  const untrusted = (await request(direct, 'https')).headers.get('set-cookie')!;
  const trusted = (await request(proxied, 'https')).headers.get('set-cookie')!;
  const http = (await request(proxied, 'http')).headers.get('set-cookie')!;
  assert.doesNotMatch(untrusted, /; Secure/i);
  assert.match(trusted, /; Secure/i); assert.match(trusted, /HttpOnly/i); assert.match(trusted, /SameSite=Strict/i);
  assert.doesNotMatch(http, /; Secure/i);
});
