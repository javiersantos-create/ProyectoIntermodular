import nodemailer from 'nodemailer';

export type EmailDelivery = { send: (message: { to: string; purpose: 'verify' | 'reset'; token: string }) => Promise<void> };

/** SMTP solo se activa cuando se configura explícitamente en el servidor. */
export function createEmailDelivery(smtpUrl: string, sender: string, publicOrigin: string): EmailDelivery {
  const smtp = new URL(smtpUrl), origin = new URL(publicOrigin);
  if (!['smtp:', 'smtps:'].includes(smtp.protocol) || !smtp.hostname || !smtp.username || !smtp.password) throw new Error('Configura un servidor SMTP autenticado.');
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('TRIVIA_PUBLIC_ORIGIN debe ser una dirección HTTPS sin ruta.');
  if (!sender || /[\r\n]/.test(sender)) throw new Error('Configura una dirección de correo remitente válida.');
  const port = Number(smtp.port || (smtp.protocol === 'smtps:' ? '465' : '587'));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('El puerto SMTP no es válido.');
  const transporter = nodemailer.createTransport({
    host: smtp.hostname, port,
    secure: smtp.protocol === 'smtps:', requireTLS: true,
    auth: { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  return { async send({ to, purpose, token }) {
    const link = new URL('/', origin); link.hash = `${purpose}=${token}`;
    await transporter.sendMail({ from: sender, to, subject: purpose === 'verify' ? 'Verifica tu correo en Trivia Fighter' : 'Recupera tu contraseña de Trivia Fighter', text: `${purpose === 'verify' ? 'Confirma tu correo' : 'Elige una nueva contraseña'} mediante este enlace de un solo uso, válido durante 30 minutos:\n\n${link.href}\n\nSi no lo has solicitado, ignora este mensaje.` });
  } };
}
