import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { questions } from '../src/questions';

test('la ampliación conserva 2000 propuestas y solo activa las revisadas', () => {
  const bank = JSON.parse(readFileSync('banco-preguntas/ampliacion-2000-revision.json', 'utf8'));
  assert.equal(bank.preguntas.length, 2000);
  assert.equal(new Set(bank.preguntas.map((q: {id:string}) => q.id)).size, 2000);
  const active = new Set(questions.map(q => q.id));
  for (const q of bank.preguntas) {
    assert.ok(q.fuenteOriginal?.enunciado && q.fuenteOriginal?.respuesta);
    assert.equal(active.has(q.id), q.revision === 'revisada', `Estado de revisión incorrecto: ${q.id}`);
    assert.equal(q.options.length, 4);
    assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4);
  }
  assert.equal(bank.preguntas.filter((q: {revision:string}) => q.revision === 'revisada').length, 41);
});
