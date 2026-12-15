import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { AccountStore } from '../src/accounts';
import { installAuth } from '../src/auth';

test('Google requiere nonce válido y reserva un nombre único sin vincular cuentas por correo', async () => {
  process.env.TRIVIA_GOOGLE_CLIENT_ID = '123-test.apps.googleusercontent.com';
  const accounts = new AccountStore(':memory:');
  await accounts.registerWithEmail('ocupado', 'persona@example.com', 'contraseña suficientemente larga');
  const app = express();
  installAuth(app, accounts, false, async credential => {
    const [sub, nonce] = credential.split(':'); return sub && nonce ? {sub, nonce} : null;
  });
  const server = app.listen(0, '::');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const base = `http://localhost:${address.port}`;
  try {
    const config = await fetch(`${base}/api/auth/google/config`); const {nonce} = await config.json();
    const cookie = config.headers.getSetCookie()[0].split(';')[0];
    const post = (path: string, data: object, ck: string) => fetch(`${base}${path}`, {method:'POST', headers:{'content-type':'application/json','cookie':ck}, body:JSON.stringify(data)});
    const invalid = await post('/api/auth/google/credential', {credential:'google-id:wrong'}, cookie); assert.equal(invalid.status, 401);
    const replay = await post('/api/auth/google/credential', {credential:`google-id:${nonce}`}, cookie); assert.equal(replay.status, 400);
    const fresh = await fetch(`${base}/api/auth/google/config`); const freshNonce = (await fresh.json()).nonce; const freshCookie = fresh.headers.getSetCookie()[0].split(';')[0];
    const verified = await post('/api/auth/google/credential', {credential:`google-id:${freshNonce}`}, freshCookie); assert.equal((await verified.json()).needsUsername, true);
    const pending = verified.headers.getSetCookie().find(c => c.startsWith('trivia_google_pending='))!.split(';')[0];
    const duplicate = await post('/api/auth/google/register', {username:'ocupado'}, pending); assert.equal(duplicate.status, 400);
    const registered = await post('/api/auth/google/register', {username:'jugadornuevo'}, pending); assert.equal(registered.status, 201);
    assert.equal((await registered.json()).user.username, 'jugadornuevo');
    const again = await post('/api/auth/google/register', {username:'otro'}, pending); assert.equal(again.status, 400);
    const otherConfig = await fetch(`${base}/api/auth/google/config`); const otherNonce = (await otherConfig.json()).nonce; const otherCookie = otherConfig.headers.getSetCookie()[0].split(';')[0];
    const login = await post('/api/auth/google/credential', {credential:`google-id:${otherNonce}`}, otherCookie); assert.equal((await login.json()).user.username, 'jugadornuevo');
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); accounts.close(); delete process.env.TRIVIA_GOOGLE_CLIENT_ID; }
});

test('la cuenta de Google mantiene sesión cuando está activa la verificación por correo', async () => {
  process.env.TRIVIA_GOOGLE_CLIENT_ID = '123-test.apps.googleusercontent.com';
  const accounts = new AccountStore(':memory:', true);
  const app = express();
  installAuth(app, accounts, false, async credential => {
    const [sub, nonce] = credential.split(':'); return sub && nonce ? {sub, nonce} : null;
  }, {async send() {}});
  const server = app.listen(0, '::');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const base = `http://localhost:${address.port}`;
  try {
    const config = await fetch(`${base}/api/auth/google/config`);
    const nonce = (await config.json()).nonce;
    const cookie = config.headers.getSetCookie()[0].split(';')[0];
    const post = (path: string, data: object, ck: string) => fetch(`${base}${path}`, {method:'POST', headers:{'content-type':'application/json','cookie':ck}, body:JSON.stringify(data)});
    const verified = await post('/api/auth/google/credential', {credential:`identidad-google:${nonce}`}, cookie);
    assert.equal((await verified.json()).needsUsername, true);
    const pending = verified.headers.getSetCookie().find(c => c.startsWith('trivia_google_pending='))!.split(';')[0];
    const registered = await post('/api/auth/google/register', {username:'jugadora'}, pending);
    assert.equal(registered.status, 201);
    const session = registered.headers.getSetCookie().find(c => c.startsWith('trivia_session='))!.split(';')[0];
    const response = await fetch(`${base}/api/auth/me`, {headers:{cookie:session}});
    const me = await response.json();
    assert.equal(me.emailVerificationRequired, true);
    assert.equal(me.user.username, 'jugadora');
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); accounts.close(); delete process.env.TRIVIA_GOOGLE_CLIENT_ID; }
});
