import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export type Account = { id: string; username: string };
export type MatchRecord = { userId: string; outcome: 'win' | 'loss' | 'draw' | 'cancelled'; reason: 'ko' | 'time' | 'abandon'; mode: 'bot' | 'human'; correct: number; incorrect: number; timeout: number; bestStreak: number; damageDealt: number };
export type HistoryFilter = { mode: 'all' | 'bot' | 'human'; outcome: 'all' | MatchRecord['outcome'] };

export function canonicalUsername(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const username = input.trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_]{3,20}$/.test(username) ? username : null;
}
export function canonicalEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email)) return null;
  const [local] = email.split('@');
  return local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..') ? email : null;
}
function validPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 12 && Buffer.byteLength(value, 'utf8') <= 256;
}
async function passwordHash(password: string, salt: string): Promise<Buffer> {
  return await new Promise((resolve, reject) => scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, result) => error ? reject(error) : resolve(result)));
}

export class AccountStore {
  private db: DatabaseSync;
  constructor(filename: string, private readonly requireVerifiedEmail = false) {
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS google_identities (subject TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS user_emails (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, email TEXT NOT NULL UNIQUE);
      CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS guest_trials (token_hash TEXT PRIMARY KEY, used INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS match_history (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, played_at INTEGER NOT NULL, outcome TEXT NOT NULL, reason TEXT NOT NULL, mode TEXT NOT NULL, correct INTEGER NOT NULL, incorrect INTEGER NOT NULL, timeout INTEGER NOT NULL, best_streak INTEGER NOT NULL, damage_dealt INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS match_history_user ON match_history(user_id, played_at DESC);
      CREATE TABLE IF NOT EXISTS verified_emails (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS email_actions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, purpose TEXT NOT NULL CHECK(purpose IN ('verify', 'reset')), expires_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS email_actions_user_purpose ON email_actions(user_id, purpose);`);
  }
  isReserved(name: unknown): boolean {
    const username = canonicalUsername(name);
    return !!username && !!this.db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  }
  async register(name: unknown, password: unknown): Promise<{ok: true; user: Account} | {ok: false; error: string}> {
    const username = canonicalUsername(name);
    if (!username) return { ok: false, error: 'El usuario debe tener entre 3 y 20 letras sin acentos, números o guiones bajos.' };
    if (!validPassword(password)) return { ok: false, error: 'La contraseña debe tener al menos 12 caracteres y no superar 256 bytes.' };
    const salt = randomBytes(16).toString('hex'), hash = await passwordHash(password, salt), id = randomUUID();
    try { this.db.prepare('INSERT INTO users (id, username, salt, password_hash) VALUES (?, ?, ?, ?)').run(id, username, salt, hash.toString('hex')); }
    catch (error) {
      if (this.isReserved(username)) return { ok: false, error: 'Este nombre de usuario ya está registrado.' };
      throw error;
    }
    return { ok: true, user: { id, username } };
  }
  async login(name: unknown, password: unknown): Promise<Account | null> {
    const username = canonicalUsername(name);
    if (!username || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 256) return null;
    const row = this.db.prepare('SELECT id, username, salt, password_hash FROM users WHERE username = ?').get(username) as {id: string; username: string; salt: string; password_hash: string} | undefined;
    const hash = await passwordHash(password, row?.salt ?? '00000000000000000000000000000000');
    const expected = row ? Buffer.from(row.password_hash, 'hex') : Buffer.alloc(64);
    return timingSafeEqual(hash, expected) && row ? { id: row.id, username: row.username } : null;
  }
  async registerWithEmail(name: unknown, rawEmail: unknown, password: unknown): Promise<{ok: true; user: Account} | {ok: false; error: string}> {
    const username = canonicalUsername(name), email = canonicalEmail(rawEmail);
    if (!username) return { ok: false, error: 'El usuario debe tener entre 3 y 20 letras sin acentos, números o guiones bajos.' };
    if (!email) return { ok: false, error: 'Escribe un correo electrónico válido.' };
    if (!validPassword(password)) return { ok: false, error: 'La contraseña debe tener al menos 12 caracteres y no superar 256 bytes.' };
    const salt = randomBytes(16).toString('hex'), hash = await passwordHash(password, salt), id = randomUUID();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('INSERT INTO users (id, username, salt, password_hash) VALUES (?, ?, ?, ?)').run(id, username, salt, hash.toString('hex'));
      this.db.prepare('INSERT INTO user_emails (user_id, email) VALUES (?, ?)').run(id, email);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      if (this.isReserved(username)) return { ok: false, error: 'Este nombre de usuario ya está registrado.' };
      if (this.db.prepare('SELECT user_id FROM user_emails WHERE email = ?').get(email)) return { ok: false, error: 'Este correo ya está registrado.' };
      throw error;
    }
    return { ok: true, user: { id, username } };
  }
  async loginWithEmail(rawEmail: unknown, password: unknown): Promise<Account | null> {
    const email = canonicalEmail(rawEmail);
    if (!email || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 256) return null;
    const row = this.db.prepare('SELECT users.id, users.username, users.salt, users.password_hash FROM users JOIN user_emails ON users.id = user_emails.user_id WHERE user_emails.email = ?').get(email) as {id: string; username: string; salt: string; password_hash: string} | undefined;
    const hash = await passwordHash(password, row?.salt ?? '00000000000000000000000000000000');
    const expected = row ? Buffer.from(row.password_hash, 'hex') : Buffer.alloc(64);
    return timingSafeEqual(hash, expected) && row ? { id: row.id, username: row.username } : null;
  }
  hasGoogleIdentity(userId: string): boolean { return !!this.db.prepare('SELECT subject FROM google_identities WHERE user_id = ?').get(userId); }
  googleUser(subject: string): Account | null {
    const row = this.db.prepare('SELECT users.id, users.username FROM users JOIN google_identities ON users.id = google_identities.user_id WHERE google_identities.subject = ?').get(subject);
    return row ? { id: String(row.id), username: String(row.username) } : null;
  }
  registerGoogle(subject: string, name: unknown): {ok: true; user: Account} | {ok: false; error: string} {
    const username = canonicalUsername(name);
    if (!username) return { ok: false, error: 'El usuario debe tener entre 3 y 20 letras sin acentos, números o guiones bajos.' };
    const id = randomUUID();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (this.googleUser(subject)) { this.db.exec('ROLLBACK'); return {ok: false, error: 'Esta cuenta de Google ya está registrada. Inicia sesión de nuevo.'}; }
      this.db.prepare('INSERT INTO users (id, username, salt, password_hash) VALUES (?, ?, ?, ?)').run(id, username, randomBytes(16).toString('hex'), randomBytes(64).toString('hex'));
      this.db.prepare('INSERT INTO google_identities (subject, user_id) VALUES (?, ?)').run(subject, id);
      this.db.exec('COMMIT');
      return {ok: true, user: {id, username}};
    } catch (error) {
      this.db.exec('ROLLBACK');
      if (this.isReserved(username)) return {ok: false, error: 'Este nombre de usuario ya está registrado.'};
      throw error;
    }
  }
  createSession(user: Account): string {
    const token = randomBytes(32).toString('hex');
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    this.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(digest(token), user.id, Date.now() + SESSION_MS);
    return token;
  }
  session(token: unknown): Account | null {
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return null;
    const row = this.db.prepare('SELECT users.id, users.username FROM sessions JOIN users ON sessions.user_id = users.id WHERE sessions.token_hash = ? AND sessions.expires_at > ?').get(digest(token), Date.now());
    return row && (!this.requireVerifiedEmail || this.hasVerifiedEmail(String(row.id)) || this.hasGoogleIdentity(String(row.id))) ? { id: String(row.id), username: String(row.username) } : null;
  }
  revoke(token: unknown): void { if (typeof token === 'string' && /^[0-9a-f]{64}$/.test(token)) this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest(token)); }
  createGuestTrial(): string {
    const token = randomBytes(32).toString('hex');
    this.db.prepare('DELETE FROM guest_trials WHERE expires_at <= ?').run(Date.now());
    this.db.prepare('INSERT INTO guest_trials (token_hash, expires_at) VALUES (?, ?)').run(digest(token), Date.now() + 365 * 24 * 60 * 60 * 1000);
    return token;
  }
  guestTrialAvailable(token: unknown): boolean {
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return false;
    return !!this.db.prepare('SELECT token_hash FROM guest_trials WHERE token_hash = ? AND used = 0 AND expires_at > ?').get(digest(token), Date.now());
  }
  guestTrialKnown(token: unknown): boolean {
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return false;
    return !!this.db.prepare('SELECT token_hash FROM guest_trials WHERE token_hash = ? AND expires_at > ?').get(digest(token), Date.now());
  }
  consumeGuestTrials(tokens: string[]): boolean {
    if (new Set(tokens).size !== tokens.length) return false;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const token of tokens) {
        if (!/^[0-9a-f]{64}$/.test(token) || Number(this.db.prepare('UPDATE guest_trials SET used = 1 WHERE token_hash = ? AND used = 0 AND expires_at > ?').run(digest(token), Date.now()).changes) !== 1) {
          this.db.exec('ROLLBACK'); return false;
        }
      }
      this.db.exec('COMMIT'); return true;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  recordMatches(records: MatchRecord[]): void {
    if (!records.length) return;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const insert = this.db.prepare('INSERT INTO match_history VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const prune = this.db.prepare('DELETE FROM match_history WHERE user_id = ? AND rowid NOT IN (SELECT rowid FROM match_history WHERE user_id = ? ORDER BY played_at DESC, rowid DESC LIMIT 100)');
      for (const record of records) {
        insert.run(randomUUID(), record.userId, Date.now(), record.outcome, record.reason, record.mode, record.correct, record.incorrect, record.timeout, record.bestStreak, record.damageDealt);
        prune.run(record.userId, record.userId);
      }
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  matchHistory(userId: string, filter: HistoryFilter = { mode: 'all', outcome: 'all' }) {
    return this.db.prepare(`SELECT id, played_at AS playedAt, outcome, reason, mode, correct, incorrect, timeout, best_streak AS bestStreak, damage_dealt AS damageDealt
      FROM match_history WHERE user_id = ? AND (? = 'all' OR mode = ?) AND (? = 'all' OR outcome = ?)
      ORDER BY played_at DESC, rowid DESC LIMIT 20`).all(userId, filter.mode, filter.mode, filter.outcome, filter.outcome);
  }
  matchSummary(userId: string) {
    return this.db.prepare(`SELECT COUNT(*) AS total,
      COALESCE(SUM(outcome = 'win'), 0) AS wins, COALESCE(SUM(outcome = 'loss'), 0) AS losses,
      COALESCE(SUM(outcome = 'draw'), 0) AS draws, COALESCE(SUM(outcome = 'cancelled'), 0) AS cancelled,
      COALESCE(SUM(correct), 0) AS correct, COALESCE(SUM(incorrect), 0) AS incorrect,
      COALESCE(SUM(timeout), 0) AS timeout, COALESCE(MAX(best_streak), 0) AS bestStreak
      FROM match_history WHERE user_id = ?`).get(userId);
  }
  hasVerifiedEmail(userId: string): boolean {
    return !!this.db.prepare('SELECT user_id FROM verified_emails WHERE user_id = ?').get(userId);
  }
  issueEmailAction(rawEmail: unknown, purpose: 'verify' | 'reset', now = Date.now()): { email: string; token: string } | null {
    const email = canonicalEmail(rawEmail);
    if (!email) return null;
    const row = this.db.prepare('SELECT user_id FROM user_emails WHERE email = ?').get(email) as { user_id: string } | undefined;
    if (!row || (purpose === 'reset' && !this.hasVerifiedEmail(row.user_id)) || (purpose === 'verify' && this.hasVerifiedEmail(row.user_id))) return null;
    const recent = this.db.prepare('SELECT expires_at FROM email_actions WHERE user_id = ? AND purpose = ? ORDER BY expires_at DESC LIMIT 1').get(row.user_id, purpose) as { expires_at: number } | undefined;
    if (recent && recent.expires_at > now + 29 * 60 * 1000) return null;
    const token = randomBytes(32).toString('hex');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('DELETE FROM email_actions WHERE expires_at <= ? OR (user_id = ? AND purpose = ?)').run(now, row.user_id, purpose);
      this.db.prepare('INSERT INTO email_actions (token_hash, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)').run(digest(token), row.user_id, purpose, now + 30 * 60 * 1000);
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
    return { email, token };
  }
  async verifyEmail(token: unknown, password: unknown): Promise<boolean> {
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token) || !validPassword(password)) return false;
    const row = this.db.prepare("SELECT user_id FROM email_actions WHERE token_hash = ? AND purpose = 'verify' AND expires_at > ?").get(digest(token), Date.now()) as { user_id: string } | undefined;
    if (!row) return false;
    const salt = randomBytes(16).toString('hex'), hash = await passwordHash(password, salt);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const consumed = this.db.prepare("DELETE FROM email_actions WHERE token_hash = ? AND purpose = 'verify' AND expires_at > ?").run(digest(token), Date.now());
      if (Number(consumed.changes) !== 1) { this.db.exec('ROLLBACK'); return false; }
      this.db.prepare('UPDATE users SET salt = ?, password_hash = ? WHERE id = ?').run(salt, hash.toString('hex'), row.user_id);
      this.db.prepare('INSERT OR IGNORE INTO verified_emails (user_id) VALUES (?)').run(row.user_id);
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
      this.db.exec('COMMIT'); return true;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  async resetPassword(token: unknown, password: unknown, now = Date.now()): Promise<string | null> {
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token) || !validPassword(password)) return null;
    const row = this.db.prepare("SELECT user_id FROM email_actions WHERE token_hash = ? AND purpose = 'reset' AND expires_at > ?").get(digest(token), now) as { user_id: string } | undefined;
    if (!row) return null;
    const salt = randomBytes(16).toString('hex'), hash = await passwordHash(password, salt);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const consumed = this.db.prepare("DELETE FROM email_actions WHERE token_hash = ? AND purpose = 'reset' AND expires_at > ?").run(digest(token), Date.now());
      if (Number(consumed.changes) !== 1) { this.db.exec('ROLLBACK'); return null; }
      this.db.prepare('UPDATE users SET salt = ?, password_hash = ? WHERE id = ?').run(salt, hash.toString('hex'), row.user_id);
      this.db.prepare('DELETE FROM email_actions WHERE user_id = ?').run(row.user_id);
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
      this.db.exec('COMMIT'); return row.user_id;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  close(): void { this.db.close(); }
}
