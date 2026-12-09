import test from 'node:test';
import assert from 'node:assert/strict';
import { questions } from '../src/questions';
import { selectQuestion } from '../src/question-selection';

test('el banco contiene preguntas válidas y sin identificadores repetidos', () => {
  const ids = new Set<string>();
  for (const question of questions) {
    assert.ok(question.id.trim(), 'Cada pregunta necesita un identificador');
    assert.ok(!ids.has(question.id), `Identificador repetido: ${question.id}`);
    ids.add(question.id);
    assert.ok(question.text.trim(), `Falta el enunciado de ${question.id}`);
    assert.ok(question.category.trim(), `Falta la categoría de ${question.id}`);
    assert.ok(Number.isInteger(question.difficulty) && question.difficulty >= 1 && question.difficulty <= 5, `Nivel inválido: ${question.id}`);
    assert.equal(question.options.length, 4, `${question.id} debe tener cuatro respuestas`);
    const options = question.options.map(option => option.trim().toLocaleLowerCase('es'));
    assert.ok(options.every(Boolean), `Hay una respuesta vacía en ${question.id}`);
    assert.equal(new Set(options).size, options.length, `Respuestas duplicadas en ${question.id}`);
    assert.ok(Number.isInteger(question.correctIndex) && question.correctIndex >= 0 && question.correctIndex < options.length, `Respuesta correcta inválida: ${question.id}`);
  }
});

test('agota cada grupo antes de repetir y mantiene historiales independientes', () => {
  const pool = questions.filter(question => question.category === 'Geografía' && question.difficulty === 1);
  assert.ok(pool.length >= 2);
  const used = new Set<string>();
  const independent = new Set<string>();
  const first = selectQuestion(pool, used, null, () => 0);
  assert.equal(selectQuestion(pool, independent, null, () => 0).id, first.id);
  const seen = new Set([first.id]);
  let previous = first;
  for (let i = 1; i < pool.length; i++) {
    const selected = selectQuestion(pool, used, previous.id, () => 0);
    assert.ok(!seen.has(selected.id), 'no repite antes de agotar el grupo');
    seen.add(selected.id); previous = selected;
  }
  assert.equal(seen.size, pool.length);
  const again = selectQuestion(pool, used, previous.id, () => 0);
  assert.notEqual(again.id, previous.id);
  assert.equal(used.size, 1);
  assert.equal(independent.size, 1);
});

test('cada grupo tiene varias preguntas y los enunciados no están duplicados', () => {
  const texts = questions.map(q => q.text.trim().toLocaleLowerCase('es'));
  assert.equal(new Set(texts).size, texts.length);
  for (const category of new Set(questions.map(q => q.category))) {
    for (let difficulty = 1; difficulty <= 5; difficulty++) {
      assert.ok(questions.filter(q => q.category === category && q.difficulty === difficulty).length >= 3, `Faltan alternativas en ${category}, nivel ${difficulty}`);
    }
  }
});

test('cada categoría tiene preguntas para los cinco niveles de dificultad', () => {
  const categories = new Set(questions.map(question => question.category));
  assert.ok(categories.size > 0);
  for (const category of categories) {
    for (let difficulty = 1; difficulty <= 5; difficulty++) {
      assert.ok(questions.some(question => question.category === category && question.difficulty === difficulty), `Falta ${category}, nivel ${difficulty}`);
    }
  }
});
