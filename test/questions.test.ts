import test from 'node:test';
import assert from 'node:assert/strict';
import { questions } from '../src/questions';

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

test('cada categoría tiene preguntas para los cinco niveles de dificultad', () => {
  const categories = new Set(questions.map(question => question.category));
  assert.ok(categories.size > 0);
  for (const category of categories) {
    for (let difficulty = 1; difficulty <= 5; difficulty++) {
      assert.ok(questions.some(question => question.category === category && question.difficulty === difficulty), `Falta ${category}, nivel ${difficulty}`);
    }
  }
});
