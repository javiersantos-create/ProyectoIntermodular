import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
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
