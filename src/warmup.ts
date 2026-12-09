import { randomInt, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { Question } from './questions';
import { selectQuestion } from './question-selection';

type VisibleQuestion = { token: string; text: string; category: string; options: string[]; durationMs: number };
type Pending = { token: string; correctAnswer: string; correctIndex: number; deadline: number };
type Config = { durationMs?: number; now?: () => number; orderAnswers?: (answers: string[]) => string[]; choose?: (length: number) => number };

function shuffle(items: string[]): string[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) { const j = randomInt(i + 1); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}

/** Una instancia por jugador; no comparte puntuación ni estado con el combate. */
export class Warmup {
  private readonly pool: Question[];
  private readonly used = new Set<string>();
  private readonly now: () => number;
  private readonly durationMs: number;
  private readonly orderAnswers: (answers: string[]) => string[];
  private readonly choose: (length: number) => number;
  private lastId: string | null = null;
  private pending: Pending | null = null;

  constructor(questions: Question[], config: Config = {}) {
    this.pool = questions.filter(question => question.difficulty === 1);
    if (!this.pool.length) throw new Error('No hay preguntas fáciles para la espera.');
    this.now = config.now ?? (() => performance.now());
    this.durationMs = config.durationMs ?? 10000;
    this.orderAnswers = config.orderAnswers ?? shuffle;
    this.choose = config.choose ?? randomInt;
  }
  next(): {ok: true; question: VisibleQuestion} | {ok: false; error: string} {
    if (this.pending && this.now() < this.pending.deadline) return { ok: false, error: 'Responde a la pregunta actual o espera a que termine el tiempo.' };
    const item = selectQuestion(this.pool, this.used, this.lastId, this.choose);
    this.lastId = item.id;
    const options = this.orderAnswers([...item.options]), correctAnswer = item.options[item.correctIndex];
    const token = randomUUID();
    this.pending = { token, correctAnswer, correctIndex: options.indexOf(correctAnswer), deadline: this.now() + this.durationMs };
    return { ok: true, question: { token, text: item.text, category: item.category, options, durationMs: this.durationMs } };
  }
  answer(data: unknown): {ok: true; outcome: 'correct' | 'incorrect' | 'timeout'; correctAnswer?: string} | {ok: false; error: string} {
    if (!data || typeof data !== 'object') return { ok: false, error: 'Respuesta no válida.' };
    const { token, index } = data as {token?: unknown; index?: unknown};
    if (!this.pending || typeof token !== 'string' || token !== this.pending.token) return { ok: false, error: 'La pregunta ya no está disponible.' };
    if (this.now() >= this.pending.deadline) { this.pending = null; return { ok: true, outcome: 'timeout' }; }
    if (!Number.isInteger(index) || (index as number) < 0 || (index as number) > 3) return { ok: false, error: 'Respuesta no válida.' };
    const outcome = index === this.pending.correctIndex ? 'correct' : 'incorrect';
    const correctAnswer = this.pending.correctAnswer;
    this.pending = null;
    return { ok: true, outcome, correctAnswer };
  }
}
