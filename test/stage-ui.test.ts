import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../src/server';

test('la página sirve la lógica de escenarios antes de la aplicación', async (t) => {
  const server = createGameServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  t.after(() => server.io.close());
  const url = `http://127.0.0.1:${address.port}`;
  const response = await fetch(url); assert.equal(response.status, 200); const html = await response.text();
  const effectScript = html.indexOf('src="/stage-effects.js"');
  assert.ok(effectScript >= 0 && effectScript < html.indexOf('src="/app.js"'));
  assert.match(html, /id="arena-flair"/);
  const script = await fetch(`${url}/stage-effects.js`); assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type') ?? '', /javascript/);
});
