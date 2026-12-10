import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../src/server';

test('el servidor entrega la guía y la carga antes de la aplicación', async (t) => {
  const server = createGameServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  t.after(() => server.io.close());
  const url = `http://127.0.0.1:${address.port}`;
  const response = await fetch(url); assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.indexOf('src="/guide.js"') >= 0 && html.indexOf('src="/guide.js"') < html.indexOf('src="/app.js"'));
  assert.ok(html.indexOf('src="/room-invite.js"') >= 0 && html.indexOf('src="/room-invite.js"') < html.indexOf('src="/app.js"'));
  assert.match(html, /id="copy-room-link"/);
  assert.match(html, /id="room-invite-link" type="text" readonly/);
  assert.equal((await fetch(`${url}/room-invite.js`)).status, 200);
  assert.ok(html.indexOf('src="/battle-music.js"') >= 0 && html.indexOf('src="/battle-music.js"') < html.indexOf('src="/app.js"'));
  assert.equal((html.match(/class="music-toggle audio-icon"/g) ?? []).length, 2);
  assert.equal((html.match(/class="music-volume"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /class="effects-toggle/);
  assert.match(html, /class="setup-settings"/);
  assert.equal((await fetch(`${url}/battle-music.js`)).status, 200);
  assert.match(html, /id="combat-impact" class="combat-impact" aria-hidden="true" hidden/);
  assert.match(html, /id="game-guide" aria-labelledby="guide-title"/);
  assert.equal((html.match(/class="guide-open"/g) ?? []).length, 2);
  const script = await fetch(`${url}/guide.js`); assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type') ?? '', /javascript/);
});
