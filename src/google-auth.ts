import { OAuth2Client } from 'google-auth-library';

// La clave pública de Google, firma, audiencia, emisor y caducidad se comprueban en servidor.
export type GoogleIdentity = { sub: string; nonce?: string };
const client = new OAuth2Client();
export async function verifyGoogleCredential(token: string, clientId: string): Promise<GoogleIdentity | null> {
  try {
    const ticket = await client.verifyIdToken({ idToken: token, audience: clientId });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.nonce || !payload.iat || payload.iat > Math.floor(Date.now() / 1000) + 60) return null;
    return { sub: payload.sub, nonce: payload.nonce };
  } catch { return null; }
}
