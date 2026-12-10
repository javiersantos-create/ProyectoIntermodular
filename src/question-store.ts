import { DatabaseSync } from 'node:sqlite';
import type { Question } from './questions';

/** Banco local persistente. Las preguntas iniciales solo se insertan si aún no existen. */
export class QuestionStore {
  private db: DatabaseSync;
  constructor(filename: string, seed: Question[]) {
    this.db = new DatabaseSync(filename);
    this.db.exec(`CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      difficulty INTEGER NOT NULL CHECK(difficulty BETWEEN 1 AND 5),
      text TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_index INTEGER NOT NULL CHECK(correct_index BETWEEN 0 AND 3)
    ); CREATE INDEX IF NOT EXISTS questions_category_difficulty ON questions(category, difficulty);`);
    const insert = this.db.prepare('INSERT OR IGNORE INTO questions (id, category, difficulty, text, options_json, correct_index) VALUES (?, ?, ?, ?, ?, ?)');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const q of seed) insert.run(q.id, q.category, q.difficulty, q.text, JSON.stringify(q.options), q.correctIndex);
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); this.db.close(); throw error; }
  }
  all(): Question[] {
    return this.db.prepare('SELECT id, category, difficulty, text, options_json, correct_index FROM questions ORDER BY rowid').all().map(row => {
      const options: unknown = JSON.parse(String(row.options_json));
      if (!Array.isArray(options) || options.length !== 4 || options.some(option => typeof option !== 'string')) throw new Error('Pregunta inválida en la base de datos');
      return { id: String(row.id), category: String(row.category), difficulty: Number(row.difficulty), text: String(row.text), options, correctIndex: Number(row.correct_index) };
    });
  }
  close(): void { this.db.close(); }
}
