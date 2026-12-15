import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../src/server';
import { AccountStore } from '../src/accounts';
import { io as connectClient, type Socket } from 'socket.io-client';

test('la cuenta necesita verificar el correo y recuperar contraseña invalida sesiones y enlaces', { timeout: 15000 }, async t => {
  const sent: Array<{to: string; purpose: 'verify'|'reset'; token: string}> = [];
  const server = createGameServer({ emailDelivery: { async send(message) { sent.push(message); } } });
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  t.after(() => server.io.close());
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const post = (route: string, data: object, cookie?: string) => fetch(`${url}/api/auth/${route}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(data) });
  const originalPassword = 'contraseña elegida antes de verificar';
  const verifiedPassword = 'contraseña elegida al verificar';
  const resetPassword = 'otra contraseña nueva segura';
  const registered = await post('email/register', { username: 'Prueba', email: 'Prueba@example.com', password: originalPassword });
  assert.equal(registered.status, 201); assert.equal((await registered.json() as {verificationRequired: boolean}).verificationRequired, true);
  assert.equal(registered.headers.get('set-cookie'), null); assert.equal(sent.length, 1); assert.equal(sent[0].to, 'prueba@example.com');
  assert.equal((await post('email/login', { email: 'prueba@example.com', password: originalPassword })).status, 401);
  assert.equal((await post('login', { username: 'prueba', password: originalPassword })).status, 401);
  assert.equal((await post('register', { username: 'otra', password: originalPassword })).status, 403);
  const verifyToken = sent[0].token;
  const [v1, v2] = await Promise.all([post('email/verify', { token: verifyToken, password: verifiedPassword }), post('email/verify', { token: verifyToken, password: verifiedPassword })]);
  assert.deepEqual([v1.status, v2.status].sort(), [200, 400]);
  assert.equal((await post('email/login', { email: 'prueba@example.com', password: originalPassword })).status, 401);
  const login = await post('email/login', { email: 'prueba@example.com', password: verifiedPassword }); assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie')!.split(';')[0];
  const sockets: Socket[] = [];
  t.after(() => sockets.forEach(socket => socket.disconnect()));
  const connect = async () => {
    const socket = connectClient(url, { forceNew: true, reconnection: false, extraHeaders: { cookie } }); sockets.push(socket);
    await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); }); return socket;
  };
  const socket = await connect();
  const join = await new Promise<{ok: boolean; secret: string}>(resolve => socket.emit('join', { name: 'prueba', mode: 'bot' }, resolve)); assert.equal(join.ok, true);
  const started = new Promise<void>(resolve => socket.once('match:started', () => resolve()));
  assert.equal((await new Promise<{ok: boolean}>(resolve => socket.emit('character:select', 'valeria', resolve))).ok, true); await started;
  const disconnected = new Promise<void>(resolve => socket.once('disconnect', () => resolve()));
  const unknown = await post('email/action', { email: 'nadie@example.com', purpose: 'reset' });
  const known = await post('email/action', { email: 'prueba@example.com', purpose: 'reset' });
  assert.deepEqual(await unknown.json(), await known.json());
  await new Promise(resolve => setImmediate(resolve)); assert.equal(sent.at(-1)?.purpose, 'reset');
  const token = sent.at(-1)!.token;
  assert.equal((await post('email/reset', { token, password: 'corta' })).status, 400);
  assert.equal((await post('email/reset', { token, password: resetPassword })).status, 200);
  await disconnected;
  const staleSocket = await connect();
  const resumed = await new Promise<{ok: boolean}>(resolve => staleSocket.emit('session:resume', join.secret, resolve));
  assert.equal(resumed.ok, false, 'la sesión anterior no puede recuperar la partida');
  assert.equal((await post('email/reset', { token, password: resetPassword })).status, 400);
  assert.equal(((await (await fetch(`${url}/api/auth/me`, { headers: { cookie } })).json()) as { user: unknown }).user, null);
  assert.equal((await post('email/login', { email: 'prueba@example.com', password: verifiedPassword })).status, 401);
  assert.equal((await post('email/login', { email: 'prueba@example.com', password: resetPassword })).status, 200);
});

test('los enlaces caducan y no autorizan la verificación', async t => {
  const store = new AccountStore(':memory:'); t.after(() => store.close());
  assert.equal((await store.registerWithEmail('caduca', 'caduca@example.com', 'contraseña segura inicial')).ok, true);
  const action = store.issueEmailAction('caduca@example.com', 'verify', Date.now() - 31 * 60 * 1000); assert.ok(action);
  assert.equal(await store.verifyEmail(action.token, 'contraseña segura nueva'), false);
});

test('una cuenta no puede generar enlaces repetidos de forma inmediata y se invalida el enlace anterior', async t => {
  const store = new AccountStore(':memory:'); t.after(() => store.close());
  assert.equal((await store.registerWithEmail('limite', 'limite@example.com', 'contraseña segura inicial')).ok, true);
  const now = Date.now();
  const first = store.issueEmailAction('limite@example.com', 'verify', now); assert.ok(first);
  assert.equal(store.issueEmailAction('limite@example.com', 'verify', now + 1000), null);
  const second = store.issueEmailAction('limite@example.com', 'verify', now + 61000); assert.ok(second);
  assert.equal(await store.verifyEmail(first.token, 'contraseña segura nueva'), false);
  assert.equal(await store.verifyEmail(second.token, 'contraseña segura nueva'), true);
});

test('al activar la verificación, las sesiones previas no permiten entrar sin verificar', async t => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const directory = mkdtempSync(path.join(tmpdir(), 'trivia-cuentas-'));
  const filename = path.join(directory, 'accounts.sqlite');
  const oldStore = new AccountStore(filename);
  const registered = await oldStore.registerWithEmail('anterior', 'anterior@example.com', 'contraseña segura inicial'); assert.ok(registered.ok);
  const oldSession = oldStore.createSession(registered.user); oldStore.close();
  const strict = new AccountStore(filename, true); t.after(() => { strict.close(); rmSync(directory, { recursive: true, force: true }); });
  assert.equal(strict.session(oldSession), null);
  const verification = strict.issueEmailAction('anterior@example.com', 'verify'); assert.ok(verification);
  assert.equal(await strict.verifyEmail(verification.token, 'contraseña segura nueva'), true);
  assert.equal(strict.session(oldSession), null);
  const user = await strict.loginWithEmail('anterior@example.com', 'contraseña segura nueva'); assert.ok(user);
  assert.equal(strict.session(strict.createSession(user))?.username, 'anterior');
});
