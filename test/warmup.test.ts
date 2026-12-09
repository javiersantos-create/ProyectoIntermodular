import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Warmup } from '../src/warmup';
import type { Question } from '../src/questions';

const pool: Question[] = [
  { id: 'a', text: 'Una', category: 'A', difficulty: 1, options: ['Sí', 'No', 'Tal vez', 'Nunca'], correctIndex: 0 },
  { id: 'b', text: 'Dos', category: 'B', difficulty: 1, options: ['Uno', 'Dos', 'Tres', 'Cuatro'], correctIndex: 1 },
  { id: 'c', text: 'Difícil', category: 'A', difficulty: 5, options: ['Uno', 'Dos', 'Tres', 'Cuatro'], correctIndex: 2 },
];

test('la espera usa preguntas fáciles, mezcla respuestas y valida una sola vez', () => {
  const warmup = new Warmup(pool, { choose: () => 0, orderAnswers: answers => answers.reverse() });
  const first = warmup.next(); assert.ok(first.ok);
  assert.equal(first.question.text, 'Una'); assert.equal('correctIndex' in first.question, false);
  assert.equal(warmup.next().ok, false);
  assert.equal(warmup.answer({ token: 'ajeno', index: 3 }).ok, false);
  assert.deepEqual(warmup.answer({ token: first.question.token, index: 3 }), { ok: true, outcome: 'correct', correctAnswer: 'Sí' });
  assert.equal(warmup.answer({ token: first.question.token, index: 3 }).ok, false);
  const second = warmup.next(); assert.ok(second.ok); assert.equal(second.question.text, 'Dos');
  assert.deepEqual(warmup.answer({ token: second.question.token, index: 0 }), { ok: true, outcome: 'incorrect', correctAnswer: 'Dos' });
});

test('al agotarse el tiempo puede pedirse otra pregunta sin puntuar la anterior', () => {
  let now = 100;
  const warmup = new Warmup(pool, { now: () => now, durationMs: 10000, choose: () => 0, orderAnswers: answers => answers });
  const first = warmup.next(); assert.ok(first.ok);
  assert.equal(warmup.answer({ token: first.question.token, index: 4 }).ok, false);
  now += 10000;
  assert.deepEqual(warmup.answer({ token: first.question.token, index: 0 }), { ok: true, outcome: 'timeout' });
  const next = warmup.next(); assert.ok(next.ok); assert.notEqual(next.question.text, first.question.text);
});
