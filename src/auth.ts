import type { Express, Request, Response } from 'express';
import express from 'express';
import { AccountStore, HistoryFilter } from './accounts';
import { randomBytes } from 'node:crypto';
import { verifyGoogleCredential } from './google-auth';
import type { EmailDelivery } from './email-delivery';

const COOKIE = 'trivia_session';
const GUEST_COOKIE = 'trivia_guest';
function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  const pair = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  const token = pair?.slice(name.length + 1);
  return token && /^[0-9a-f]{64}$/.test(token) ? token : null;
}
export const readSessionCookie = (header: string | undefined) => readCookie(header, COOKIE);
export const readGuestCookie = (header: string | undefined) => readCookie(header, GUEST_COOKIE);
function setCookie(req: Request, res: Response, token: string, maxAge: number) {
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/', maxAge });
}
export function installAuth(app: Express, accounts: AccountStore, guestTrial = false, googleVerify = verifyGoogleCredential, emailDelivery?: EmailDelivery, onPasswordReset?: (userId: string) => void) {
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
  // Pruebas iniciales de un solo proceso. No se vinculan cuentas por correo.
  const googleClientId = process.env.TRIVIA_GOOGLE_CLIENT_ID ?? '';
  const googleNonces = new Map<string, number>();
  const googlePending = new Map<string, {subject: string; expires: number}>();
  const googleTransportOK = (req: Request) => req.secure || (req.hostname === 'localhost' && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip ?? ''));
  const cleanGoogle = () => { const now = Date.now(); for (const [k,v] of googleNonces) if (v <= now) googleNonces.delete(k); for (const [k,v] of googlePending) if (v.expires <= now) googlePending.delete(k); };
  app.get('/api/auth/google/config', (req, res) => {
    if (!googleTransportOK(req)) return res.json({enabled: false});
    if (!googleClientId || !/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(googleClientId)) return res.json({enabled: false});
    if (limit(req, res)) return;
    cleanGoogle();
    if (googleNonces.size >= 10000) return res.status(503).json({error: 'Inténtalo más tarde.'});
    const nonce = randomBytes(32).toString('hex'); googleNonces.set(nonce, Date.now() + 5 * 60 * 1000);
    res.cookie('trivia_google_nonce', nonce, {httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api/auth/google', maxAge: 5 * 60 * 1000});
    res.json({enabled: true, clientId: googleClientId, nonce});
  });
  app.post('/api/auth/google/credential', async (req, res) => {
    if (!googleTransportOK(req)) return res.status(403).json({error: 'Google requiere HTTPS o localhost.'});
    if (!googleClientId) return res.status(503).json({error: 'Google no está configurado.'});
    if (limit(req, res)) return;
    const nonce = readCookie(req.headers.cookie, 'trivia_google_nonce');
    const expires = nonce && googleNonces.get(nonce);
    if (nonce) googleNonces.delete(nonce);
    res.clearCookie('trivia_google_nonce', {path: '/api/auth/google'});
    if (!nonce || !expires || expires <= Date.now() || typeof req.body?.credential !== 'string' || req.body.credential.length > 4096) return res.status(400).json({error: 'La solicitud de Google ha caducado. Inténtalo de nuevo.'});
    const identity = await googleVerify(req.body.credential, googleClientId);
    if (!identity || identity.nonce !== nonce) return res.status(401).json({error: 'No se pudo verificar el acceso con Google.'});
    const user = accounts.googleUser(identity.sub);
    if (user) {
      accounts.revoke(readSessionCookie(req.headers.cookie)); setCookie(req, res, accounts.createSession(user), 7 * 24 * 60 * 60 * 1000);
      return res.json({ok: true, user});
    }
    cleanGoogle();
    if (googlePending.size >= 10000) return res.status(503).json({error: 'Inténtalo más tarde.'});
    const pending = randomBytes(32).toString('hex'); googlePending.set(pending, {subject: identity.sub, expires: Date.now() + 5 * 60 * 1000});
    res.cookie('trivia_google_pending', pending, {httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api/auth/google', maxAge: 5 * 60 * 1000});
    return res.json({needsUsername: true});
  });
  app.post('/api/auth/google/register', (req, res) => {
    if (!googleTransportOK(req)) return res.status(403).json({error: 'Google requiere HTTPS o localhost.'});
    if (!googleClientId) return res.status(503).json({error: 'Google no está configurado.'});
    if (limit(req, res)) return;
    const pending = readCookie(req.headers.cookie, 'trivia_google_pending');
    const entry = pending && googlePending.get(pending);
    if (!entry || entry.expires <= Date.now()) return res.status(400).json({error: 'El registro ha caducado. Vuelve a iniciar con Google.'});
    try {
      const result = accounts.registerGoogle(entry.subject, req.body?.username);
      if (!result.ok) return res.status(400).json(result);
      googlePending.delete(pending!); res.clearCookie('trivia_google_pending', {path: '/api/auth/google'});
      accounts.revoke(readSessionCookie(req.headers.cookie)); setCookie(req, res, accounts.createSession(result.user), 7 * 24 * 60 * 60 * 1000);
      return res.status(201).json({ok: true, user: result.user});
    } catch { return res.status(500).json({error: 'No se pudo completar el registro.'}); }
  });
  app.get('/api/auth/me', (req, res) => {
    const user = accounts.session(readSessionCookie(req.headers.cookie));
    let guest = readGuestCookie(req.headers.cookie);
    if (guestTrial && !user && !accounts.guestTrialKnown(guest)) {
      guest = accounts.createGuestTrial();
      res.cookie(GUEST_COOKIE, guest, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/', maxAge: 365 * 24 * 60 * 60 * 1000 });
    }
    res.json({ user, emailVerificationRequired: !!emailDelivery, guestTrialAvailable: guestTrial && !user ? accounts.guestTrialAvailable(guest) : null });
  });
  app.get('/api/auth/history', (req, res) => {
    const user = accounts.session(readSessionCookie(req.headers.cookie));
    if (!user) return res.status(401).json({ error: 'Inicia sesión para ver tu historial.' });
    const mode = req.query.mode ?? 'all', outcome = req.query.outcome ?? 'all';
    if (typeof mode !== 'string' || !['all', 'bot', 'human'].includes(mode) || typeof outcome !== 'string' || !['all', 'win', 'loss', 'draw', 'cancelled'].includes(outcome)) return res.status(400).json({ error: 'Filtro de historial no válido.' });
    res.json({ matches: accounts.matchHistory(user.id, { mode, outcome } as HistoryFilter), summary: accounts.matchSummary(user.id) });
  });
  app.post('/api/auth/register', async (req, res) => {
    if (limit(req, res)) return;
    if (emailDelivery) return res.status(403).json({ error: 'Para crear una cuenta, utiliza un correo verificable.' });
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
      if (!user || (emailDelivery && !accounts.hasVerifiedEmail(user.id))) return res.status(401).json({ error: 'Usuario o contraseña incorrectos, o correo pendiente de verificación.' });
      accounts.revoke(readSessionCookie(req.headers.cookie));
      setCookie(req, res, accounts.createSession(user), 7 * 24 * 60 * 60 * 1000);
      res.json({ ok: true, user });
    } catch { res.status(500).json({ error: 'No se pudo iniciar sesión.' }); }
  });
  // Sin proveedor SMTP configurado el correo es únicamente para pruebas locales.
  app.post('/api/auth/email/register', async (req, res) => {
    if (limit(req, res)) return;
    try {
      const result = await accounts.registerWithEmail(req.body?.username, req.body?.email, req.body?.password);
      if (!result.ok) return res.status(400).json(result);
      if (emailDelivery) {
        const action = accounts.issueEmailAction(req.body?.email, 'verify');
        if (!action) return res.status(500).json({ error: 'No se pudo preparar la verificación.' });
        try { await emailDelivery.send({ to: action.email, purpose: 'verify', token: action.token }); }
        catch { return res.status(503).json({ error: 'La cuenta se ha creado, pero no se pudo enviar el correo. Solicita otro enlace.' }); }
        return res.status(201).json({ ok: true, verificationRequired: true });
      }
      accounts.revoke(readSessionCookie(req.headers.cookie));
      setCookie(req, res, accounts.createSession(result.user), 7 * 24 * 60 * 60 * 1000);
      res.status(201).json({ ok: true, user: result.user });
    } catch { res.status(500).json({ error: 'No se pudo completar el registro.' }); }
  });
  app.post('/api/auth/email/login', async (req, res) => {
    if (limit(req, res)) return;
    try {
      const user = await accounts.loginWithEmail(req.body?.email, req.body?.password);
      if (!user || (emailDelivery && !accounts.hasVerifiedEmail(user.id))) return res.status(401).json({ error: 'Correo o contraseña incorrectos, o correo pendiente de verificación.' });
      accounts.revoke(readSessionCookie(req.headers.cookie));
      setCookie(req, res, accounts.createSession(user), 7 * 24 * 60 * 60 * 1000);
      res.json({ ok: true, user });
    } catch { res.status(500).json({ error: 'No se pudo iniciar sesión.' }); }
  });
  const actionMessage = 'Si la dirección corresponde a una cuenta válida, recibirás un correo.';
  app.post('/api/auth/email/action', async (req, res) => {
    if (limit(req, res)) return;
    if (!emailDelivery) return res.status(503).json({ error: 'La verificación por correo aún no está configurada.' });
    const purpose = req.body?.purpose;
    if (purpose !== 'verify' && purpose !== 'reset') return res.status(400).json({ error: 'Acción no válida.' });
    try {
      const action = accounts.issueEmailAction(req.body?.email, purpose);
      if (action) void emailDelivery.send({ to: action.email, purpose, token: action.token }).catch(() => {});
    } catch { /* No se revela si la cuenta existe o si el envío ha fallado. */ }
    res.json({ ok: true, message: actionMessage });
  });
  app.post('/api/auth/email/verify', async (req, res) => {
    if (limit(req, res)) return;
    if (!emailDelivery) return res.status(503).json({ error: 'La verificación por correo aún no está configurada.' });
    try {
      if (!await accounts.verifyEmail(req.body?.token, req.body?.password)) return res.status(400).json({ error: 'Enlace no válido, caducado o contraseña no válida.' });
      res.json({ ok: true, message: 'Correo verificado. Ya puedes iniciar sesión.' });
    } catch { res.status(500).json({ error: 'No se pudo verificar el correo.' }); }
  });
  app.post('/api/auth/email/reset', async (req, res) => {
    if (limit(req, res)) return;
    if (!emailDelivery) return res.status(503).json({ error: 'La recuperación por correo aún no está configurada.' });
    try {
      const userId = await accounts.resetPassword(req.body?.token, req.body?.password);
      if (!userId) return res.status(400).json({ error: 'Enlace no válido, caducado o contraseña no válida.' });
      onPasswordReset?.(userId);
      res.json({ ok: true, message: 'Contraseña actualizada. Ya puedes iniciar sesión.' });
    } catch { res.status(500).json({ error: 'No se pudo actualizar la contraseña.' }); }
  });
  app.post('/api/auth/logout', (req, res) => {
    accounts.revoke(readSessionCookie(req.headers.cookie));
    setCookie(req, res, '', 0); res.json({ ok: true });
  });
}
