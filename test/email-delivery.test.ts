import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmailDelivery } from '../src/email-delivery';

test('la configuración del envío exige SMTP autenticado y un origen HTTPS fijo', () => {
  assert.throws(() => createEmailDelivery('smtp://servidor.example:587', 'noreply@example.com', 'https://juego.example'), /SMTP autenticado/);
  assert.throws(() => createEmailDelivery('smtp://usuario:clave@servidor.example:587', 'noreply@example.com', 'http://juego.example'), /HTTPS/);
  assert.throws(() => createEmailDelivery('smtp://usuario:clave@servidor.example:587', 'noreply@example.com\r\nBcc:otro@example.com', 'https://juego.example'), /remitente/);
  assert.doesNotThrow(() => createEmailDelivery('smtp://usuario:clave@servidor.example:587', 'noreply@example.com', 'https://juego.example'));
});
