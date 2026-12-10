import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { AccountStore } from '../src/accounts';
import { createBackup } from '../src/backup';

test('la copia conserva cuentas e historial, ignora una transacción sin confirmar y se puede abrir aislada', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'trivia-backup-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const data = path.join(root, 'data'), dest = path.join(root, 'copias'); mkdirSync(data); mkdirSync(dest);
  const source = path.join(data, 'accounts.sqlite'), store = new AccountStore(source);
  const user = await store.register('copiatest', 'contraseña segura 123'); assert.ok(user.ok);
  const session = store.createSession(user.user);
  store.recordMatches([{ userId: user.user.id, outcome: 'win', reason: 'ko', mode: 'bot', correct: 5, incorrect: 0, timeout: 0, bestStreak: 5, damageDealt: 100 }]);
  const writer = new DatabaseSync(source);
  writer.exec("PRAGMA journal_mode=WAL; BEGIN IMMEDIATE; INSERT INTO users VALUES ('sinconfirmar','inacabado','sal','hash')");
  const output = await createBackup(source, dest);
  assert.equal(statSync(output).mode & 0o777, 0o600);
  assert.equal(readFileSync(output).includes(Buffer.from(session)), false);
  const check = new DatabaseSync(output, { readOnly: true });
  assert.equal(check.prepare("SELECT COUNT(*) AS n FROM users WHERE username = 'inacabado'").get()?.n, 0);
  assert.equal(check.prepare('SELECT COUNT(*) AS n FROM match_history').get()?.n, 1);
  check.close(); writer.exec('ROLLBACK'); writer.close(); store.close();
  const isolated = path.join(root, 'restauracion-prueba.sqlite'); copyFileSync(output, isolated);
  const restored = new AccountStore(isolated);
  assert.equal((await restored.login('COPIATEST', 'contraseña segura 123'))?.id, user.user.id);
  assert.equal(restored.matchHistory(user.user.id).length, 1);
  restored.close();
  assert.deepEqual(readdirSync(dest).filter(name => name.startsWith('.trivia-backup-')), []);
});

test('rechaza destinos inseguros y bases inválidas sin modificar archivos existentes', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'trivia-backup-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const data = path.join(root, 'data'), dest = path.join(root, 'copias'); mkdirSync(data); mkdirSync(dest);
  const source = path.join(data, 'accounts.sqlite'), store = new AccountStore(source);
  store.close();
  await assert.rejects(createBackup(source, data), /fuera del proyecto/);
  await assert.rejects(createBackup(source, process.cwd()), /fuera del proyecto/);
  const alias = path.join(root, 'alias-proyecto'); symlinkSync(process.cwd(), alias);
  await assert.rejects(createBackup(source, alias), /fuera del proyecto/);
  await assert.rejects(createBackup(source, 'relativa'), /ruta absoluta/);
  await assert.rejects(createBackup(path.join(data, 'no-existe.sqlite'), dest));
  const invalidPath = path.join(data, 'otra.sqlite'), invalid = new DatabaseSync(invalidPath); invalid.close();
  await assert.rejects(createBackup(invalidPath, dest), /estructura esperada/);
  assert.deepEqual(readdirSync(dest), []);
});

test('cada ejecución crea un archivo distinto y conserva las copias anteriores', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'trivia-backup-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const data = path.join(root, 'data'), dest = path.join(root, 'copias'); mkdirSync(data); mkdirSync(dest);
  const source = path.join(data, 'accounts.sqlite'), store = new AccountStore(source); store.close();
  const first = await createBackup(source, dest), content = readFileSync(first);
  const second = await createBackup(source, dest);
  assert.notEqual(first, second); assert.deepEqual(readFileSync(first), content);
});

test('la copia de preguntas conserva el banco y rechaza una base incorrecta', async t => {
  const { QuestionStore } = await import('../src/question-store.js');
  const { questions } = await import('../src/questions.js');
  const root = mkdtempSync(path.join(tmpdir(), 'trivia-question-backup-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const data = path.join(root, 'data'), dest = path.join(root, 'copias'); mkdirSync(data); mkdirSync(dest);
  const source = path.join(data, 'questions.sqlite'), store = new QuestionStore(source, questions); store.close();
  const copy = await createBackup(source, dest, 'questions');
  const snapshot = new DatabaseSync(copy, { readOnly: true });
  assert.equal(snapshot.prepare('SELECT COUNT(*) AS n FROM questions').get()?.n, questions.length);
  snapshot.close();
  assert.equal(statSync(copy).mode & 0o777, 0o600);
  const wrong = path.join(data, 'accounts.sqlite'), accounts = new AccountStore(wrong); accounts.close();
  await assert.rejects(createBackup(wrong, dest, 'questions'), /estructura esperada/);
});
