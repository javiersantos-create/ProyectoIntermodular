import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { AccountStore, MatchRecord } from '../src/accounts';

test('el historial persiste, pertenece a cada cuenta y limita resultados', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'trivia-history-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const filename = path.join(dir, 'accounts.sqlite'), store = new AccountStore(filename);
  const a = await store.register('luchadora', 'contraseña segura 123');
  const b = await store.register('luchador', 'contraseña segura 456');
  assert.ok(a.ok && b.ok);
  const record: MatchRecord = { userId: a.user.id, outcome: 'win', reason: 'ko', mode: 'bot', correct: 5, incorrect: 1, timeout: 0, bestStreak: 3, damageDealt: 100 };
  for (let i = 0; i < 105; i++) store.recordMatches([{ ...record, correct: i }]);
  assert.equal(store.matchHistory(b.user.id).length, 0);
  assert.equal(store.matchHistory(a.user.id).length, 20);
  assert.equal(store.matchHistory(a.user.id)[0].correct, 104);
  store.close();
  const db = new DatabaseSync(filename);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM match_history').get()?.n, 100);
  db.close();
  const reopened = new AccountStore(filename);
  assert.equal(reopened.matchHistory(a.user.id).length, 20);
  assert.equal(reopened.matchHistory(a.user.id)[0].correct, 104);
  reopened.close();
});

test('si una inserción es inválida, se revierte el historial de ambos jugadores', async () => {
  const store = new AccountStore(':memory:');
  const user = await store.register('luchadora', 'contraseña segura 123'); assert.ok(user.ok);
  const entry: MatchRecord = { userId: user.user.id, outcome: 'win', reason: 'ko', mode: 'human', correct: 1, incorrect: 0, timeout: 0, bestStreak: 1, damageDealt: 10 };
  assert.throws(() => store.recordMatches([entry, { ...entry, userId: 'no-existe' }]));
  assert.deepEqual(store.matchHistory(user.user.id), []);
  store.close();
});

test('el resumen cuenta resultados y respuestas solo de la cuenta solicitada', async () => {
  const store = new AccountStore(':memory:');
  const a = await store.register('luchadora', 'contraseña segura 123');
  const b = await store.register('luchador', 'contraseña segura 456');
  assert.ok(a.ok && b.ok);
  const entry: MatchRecord = { userId: a.user.id, outcome: 'win', reason: 'ko', mode: 'human', correct: 3, incorrect: 1, timeout: 1, bestStreak: 2, damageDealt: 30 };
  store.recordMatches([entry, { ...entry, outcome: 'loss', correct: 1, bestStreak: 1 }, { ...entry, userId: b.user.id, outcome: 'draw' }]);
  assert.deepEqual({ ...store.matchSummary(a.user.id) }, { total: 2, wins: 1, losses: 1, draws: 0, cancelled: 0, correct: 4, incorrect: 2, timeout: 2, bestStreak: 2 });
  assert.deepEqual({ ...store.matchSummary(b.user.id) }, { total: 1, wins: 0, losses: 0, draws: 1, cancelled: 0, correct: 3, incorrect: 1, timeout: 1, bestStreak: 2 });
  assert.equal(store.matchHistory(a.user.id, { mode: 'human', outcome: 'win' }).length, 1);
  assert.equal(store.matchHistory(a.user.id, { mode: 'bot', outcome: 'all' }).length, 0);
  assert.equal(store.matchHistory(b.user.id, { mode: 'all', outcome: 'win' }).length, 0);
  store.close();
});
