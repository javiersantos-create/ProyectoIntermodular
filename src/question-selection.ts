import { randomInt } from 'node:crypto';
import type { Question } from './questions';

/** Historial independiente por jugador, conservado hasta el fin de la partida. */
export function selectQuestion(pool: Question[], used: Set<string>, lastId: string | null, choose = randomInt): Question {
  if (!pool.length) throw new Error('No hay preguntas disponibles');
  let available = pool.filter(question => !used.has(question.id));
  if (!available.length) {
    for (const question of pool) used.delete(question.id);
    available = pool;
  }
  if (available.length > 1) available = available.filter(question => question.id !== lastId);
  const question = available[choose(available.length)];
  used.add(question.id);
  return question;
}
