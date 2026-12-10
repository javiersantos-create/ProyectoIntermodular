import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AccountStore } from '../src/accounts';

test('registro persistente impide nombres duplicados incluso en paralelo', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'trivia-users-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const filename = path.join(dir, 'users.sqlite');
  const store = new AccountStore(filename);
  const results = await Promise.all([store.register('@JavierSM212', 'contraseña segura 1'), store.register('javiersm212', 'contraseña segura 2')]);
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.equal(store.isReserved('@JAVIERsm212'), true);
  store.close();
  const reopened = new AccountStore(filename);
  assert.equal(reopened.isReserved('javiersm212'), true);
  assert.equal((await reopened.register('JAVIERsm212', 'otra contraseña segura')).ok, false);
  reopened.close();
});

test('acceso y sesión requieren credenciales válidas y el cierre invalida la sesión', async () => {
  const store = new AccountStore(':memory:');
  assert.equal((await store.register('ab', 'contraseña segura')).ok, false);
  assert.equal((await store.register('correcto', 'corta')).ok, false);
  const created = await store.register('@Correcto', 'contraseña segura 123'); assert.equal(created.ok, true);
  assert.equal(await store.login('correcto', 'contraseña incorrecta'), null);
  assert.equal(await store.login('inexistente', 'contraseña segura 123'), null);
  const user = await store.login('@CORRECTO', 'contraseña segura 123'); assert.ok(user);
  const token = store.createSession(user);
  assert.deepEqual(store.session(token), user);
  assert.equal(store.session('token-falso'), null);
  store.revoke(token); assert.equal(store.session(token), null);
  store.close();
});

test('cuenta y sesión sobreviven al reinicio sin guardar secretos en texto claro', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'trivia-restart-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const filename = path.join(dir, 'users.sqlite');
  const password = 'frase secreta para prueba 321';
  const store = new AccountStore(filename);
  const created = await store.register('luchador', password); assert.equal(created.ok, true);
  if (!created.ok) throw new Error('No se pudo crear la cuenta');
  const token = store.createSession(created.user);
  store.close();
  const bytes = readFileSync(filename);
  assert.equal(bytes.includes(Buffer.from(password)), false);
  assert.equal(bytes.includes(Buffer.from(token)), false);
  const reopened = new AccountStore(filename);
  assert.deepEqual(reopened.session(token), created.user);
  assert.deepEqual(await reopened.login('LUCHADOR', password), created.user);
  reopened.revoke(token); reopened.close();
  const again = new AccountStore(filename);
  assert.equal(again.session(token), null);
  again.close();
});

test('registro por correo evita duplicados y conserva la unicidad del usuario', async () => {
  const store = new AccountStore(':memory:');
  const results = await Promise.all([
    store.registerWithEmail('primer_usuario', ' Persona@Example.com ', 'frase segura para pruebas 1'),
    store.registerWithEmail('segundo_usuario', 'persona@example.com', 'frase segura para pruebas 2'),
  ]);
  assert.equal(results.filter(result => result.ok).length, 1);
  const winner = results.find(result => result.ok); assert.ok(winner && winner.ok);
  const loserName = winner.user.username === 'primer_usuario' ? 'segundo_usuario' : 'primer_usuario';
  assert.equal(store.isReserved(loserName), false, 'el registro fallido no deja un usuario huérfano');
  const newPassword = winner.user.username === 'primer_usuario' ? 'frase segura para pruebas 1' : 'frase segura para pruebas 2';
  assert.deepEqual(await store.loginWithEmail('PERSONA@example.com', newPassword), winner.user);
  assert.equal(await store.loginWithEmail('persona@example.com', 'contraseña incorrecta'), null);
  assert.equal((await store.registerWithEmail(winner.user.username.toUpperCase(), 'otro@example.com', 'frase segura para pruebas 3')).ok, false);
  assert.equal((await store.registerWithEmail('tercero', 'no-es-correo', 'frase segura para pruebas 4')).ok, false);
  store.close();
});
