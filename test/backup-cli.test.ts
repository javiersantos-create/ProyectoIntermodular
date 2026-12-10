import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AccountStore } from '../src/accounts';

test('el comando usa la carpeta de datos indicada y falla sin destino', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'trivia-backup-cli-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const data = path.join(root, 'data'), dest = path.join(root, 'dest'); mkdirSync(data); mkdirSync(dest);
  const store = new AccountStore(path.join(data, 'accounts.sqlite')); store.close();
  const run = (args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', 'src/backup.ts', ...args], { cwd: process.cwd(), env: { ...process.env, TRIVIA_DATA_DIR: data }, encoding: 'utf8' });
  const missing = run([]); assert.equal(missing.status, 1); assert.match(missing.stderr, /Uso:/);
  const success = run([dest]); assert.equal(success.status, 0, success.stderr); assert.match(success.stdout, /Copia creada:/);
  assert.equal(readdirSync(dest).filter(name => name.endsWith('.sqlite')).length, 1);
  const extra = run([dest, dest]); assert.equal(extra.status, 1); assert.equal(readdirSync(dest).length, 1);
});

test('el comando copia también el banco persistente de preguntas cuando existe', async t => {
  const { QuestionStore } = await import('../src/question-store.js');
  const { questions } = await import('../src/questions.js');
  const root = mkdtempSync(path.join(tmpdir(), 'trivia-backup-questions-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const data = path.join(root, 'data'), dest = path.join(root, 'dest'); mkdirSync(data); mkdirSync(dest);
  const accounts = new AccountStore(path.join(data, 'accounts.sqlite')); accounts.close();
  const bank = new QuestionStore(path.join(data, 'questions.sqlite'), questions); bank.close();
  const run = spawnSync(process.execPath, ['--import', 'tsx', 'src/backup.ts', dest], { cwd: process.cwd(), env: { ...process.env, TRIVIA_DATA_DIR: data }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Copia de preguntas creada:/);
  assert.equal(readdirSync(dest).filter(name => name.endsWith('.sqlite')).length, 2);
});
