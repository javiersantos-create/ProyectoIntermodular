import type { Express, Request, Response } from 'express';
import express from 'express';
import { AccountStore } from './accounts';

const COOKIE = 'trivia_session';
export function readSessionCookie(header: string | undefined): string | null {
  if (!header) return null;
  const pair = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${COOKIE}=`));
  const token = pair?.slice(COOKIE.length + 1);
  return token && /^[0-9a-f]{64}$/.test(token) ? token : null;
}
function setCookie(req: Request, res: Response, token: string, maxAge: number) {
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/', maxAge });
}
export function installAuth(app: Express, accounts: AccountStore) {
  const attempts = new Map<string, { count: number; reset: number }>();
  app.use('/api/auth', express.json({ limit: '8kb' }));
  app.use('/api/auth', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'POST') return next();
    const origin = req.get('origin');
    try { if (origin && new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Origen no permitido.' }); }
    catch { return res.status(403).json({ error: 'Origen no permitido.' }); }
    if (!req.is('application/json')) return res.status(415).json({ error: 'Solicitud no válida.' });
    next();
  });
  const limit = (req: Request, res: Response): boolean => {
    const now = Date.now(), key = req.ip ?? 'unknown';
    for (const [ip, value] of attempts) if (value.reset <= now) attempts.delete(ip);
    const entry = attempts.get(key) ?? { count: 0, reset: now + 15 * 60 * 1000 };
    entry.count++; attempts.set(key, entry);
    if (entry.count > 20) { res.status(429).json({ error: 'Demasiados intentos. Prueba más tarde.' }); return true; }
    return false;
  };
  app.get('/api/auth/me', (req, res) => res.json({ user: accounts.session(readSessionCookie(req.headers.cookie)) }));
  app.post('/api/auth/register', async (req, res) => {
    if (limit(req, res)) return;
    try {
      const result = await accounts.register(req.body?.username, req.body?.password);
      if (!result.ok) return res.status(400).json(result);
      accounts.revoke(readSessionCookie(req.headers.cookie));
      setCookie(req, res, accounts.createSession(result.user), 7 * 24 * 60 * 60 * 1000);
      res.status(201).json({ ok: true, user: result.user });
    } catch { res.status(500).json({ error: 'No se pudo completar el registro.' }); }
  });
  app.post('/api/auth/login', async (req, res) => {
    if (limit(req, res)) return;
    try {
      const user = await accounts.login(req.body?.username, req.body?.password);
      if (!user) return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
      accounts.revoke(readSessionCookie(req.headers.cookie));
      setCookie(req, res, accounts.createSession(user), 7 * 24 * 60 * 60 * 1000);
      res.json({ ok: true, user });
    } catch { res.status(500).json({ error: 'No se pudo iniciar sesión.' }); }
  });
  app.post('/api/auth/logout', (req, res) => {
    accounts.revoke(readSessionCookie(req.headers.cookie));
    setCookie(req, res, '', 0); res.json({ ok: true });
  });
}
