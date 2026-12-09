import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createGameServer } from '../src/server';

class Element {
  hidden = false; disabled = false; textContent = ''; type = '';
  dataset: Record<string, string> = {}; children: Element[] = []; attributes: Record<string, string> = {};
  classes = new Set<string>(); classList = { add: (value: string) => this.classes.add(value) };
  private listeners: Record<string, Array<() => void>> = {};
  addEventListener(event: string, handler: () => void) { (this.listeners[event] ??= []).push(handler); }
  click() { if (!this.disabled) this.listeners.click?.forEach(handler => handler()); }
  replaceChildren() { this.children = []; }
  appendChild(child: Element) { this.children.push(child); }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
}
type Pending = { event: string; args: unknown[]; respond: (error: Error | null, result?: unknown) => void };
function setup() {
  let now = 0, nextTimer = 0;
  const timers = new Map<number, () => void>(), calls: Pending[] = [];
  const socket = { timeout: () => ({ emit: (event: string, ...args: unknown[]) => { const respond = args.pop() as Pending['respond']; calls.push({ event, args, respond }); } }) };
  const elements = { panel: new Element(), category: new Element(), question: new Element(), timer: new Element(), answers: new Element(), result: new Element(), next: new Element() };
  elements.panel.hidden = true;
  const context = vm.createContext({ document: { createElement: () => new Element() }, performance: { now: () => now }, setInterval: (callback: () => void) => { timers.set(++nextTimer, callback); return nextTimer; }, clearInterval: (id: number) => timers.delete(id) });
  vm.runInContext(readFileSync(path.resolve('public/warmup-ui.js'), 'utf8'), context);
  const controller = (context.createWarmupUI as (socket: unknown, elements: unknown) => {show: () => void; hide: () => void})(socket, elements);
  const tick = (ms: number) => { now += ms; [...timers.values()].forEach(callback => callback()); };
  const elapseWithoutTick = (ms: number) => { now += ms; };
  return { elements, controller, calls, tick, elapseWithoutTick };
}
const question = { token: 'token-1', text: '¿Pregunta?', category: 'Historia', options: ['A', 'B', 'C', 'D'], durationMs: 10000 };

test('la interfaz de espera permite contestar y muestra el resultado validado', () => {
  const { elements: e, controller, calls } = setup(); controller.show(); e.next.click();
  assert.equal(calls[0].event, 'warmup:next');
  calls[0].respond(null, { ok: true, question });
  assert.equal(e.question.textContent, question.text); assert.equal(e.answers.children.length, 4);
  e.answers.children[1].click(); assert.equal(calls[1].event, 'warmup:answer');
  assert.equal((calls[1].args[0] as {token: string; index: number}).token, question.token);
  assert.equal((calls[1].args[0] as {token: string; index: number}).index, 1);
  e.answers.children[1].click(); assert.equal(calls.length, 2);
  calls[1].respond(null, { ok: true, outcome: 'incorrect', correctAnswer: 'A' });
  assert.match(e.result.textContent, /Incorrecto/); assert.equal(e.next.hidden, false);
  assert.equal(e.answers.children[0].classes.has('answer-correct'), true);
  assert.equal(e.answers.children[1].classes.has('answer-incorrect'), true);
});

test('una respuesta tardía no vuelve a mostrar la trivia tras ocultarla', () => {
  const { elements: e, controller, calls } = setup(); controller.show(); e.next.click();
  controller.hide(); calls[0].respond(null, { ok: true, question });
  assert.equal(e.panel.hidden, true); assert.equal(e.question.textContent, ''); assert.equal(e.answers.children.length, 0);
  controller.show(); e.next.click(); calls[1].respond(null, { ok: true, question });
  e.answers.children[0].click(); controller.hide(); calls[2].respond(null, { ok: true, outcome: 'correct', correctAnswer: 'A' });
  assert.equal(e.panel.hidden, true); assert.equal(e.result.textContent, '');
});

test('al agotarse el tiempo se desactivan respuestas y puede pedirse otra pregunta', () => {
  const { elements: e, controller, calls, tick } = setup(); controller.show(); e.next.click(); calls[0].respond(null, { ok: true, question });
  tick(10000); assert.match(e.result.textContent, /Tiempo agotado/);
  assert.ok(e.answers.children.every(button => button.disabled));
  assert.equal(e.next.hidden, false); assert.equal(calls.length, 1);
  e.next.click(); assert.equal(calls[1].event, 'warmup:next');
});

test('un clic tardío no envía la respuesta aunque el temporizador se haya retrasado', () => {
  const { elements: e, controller, calls, elapseWithoutTick } = setup();
  controller.show(); e.next.click(); calls[0].respond(null, { ok: true, question });
  elapseWithoutTick(10000); e.answers.children[0].click();
  assert.equal(calls.length, 1); assert.ok(e.answers.children.every(button => button.disabled));
  assert.match(e.result.textContent, /Tiempo agotado/); assert.equal(e.next.hidden, false);
});

test('si falla la red, la interfaz permite volver a intentarlo', () => {
  const { elements: e, controller, calls } = setup(); controller.show(); e.next.click();
  calls[0].respond(new Error('sin conexión'));
  assert.match(e.result.textContent, /No se pudo obtener/); assert.equal(e.next.disabled, false);
  e.next.click(); assert.equal(calls[1].event, 'warmup:next');
});

test('la página carga el controlador de espera antes de la aplicación', async (t) => {
  const server = createGameServer();
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert.ok(address && typeof address !== 'string');
  t.after(() => server.io.close());
  const url = `http://127.0.0.1:${address.port}`;
  const page = await fetch(url); assert.equal(page.status, 200); const html = await page.text();
  assert.ok(html.indexOf('src="/warmup-ui.js"') >= 0);
  assert.ok(html.indexOf('src="/warmup-ui.js"') < html.indexOf('src="/app.js"'));
  assert.match(html, /id="warmup"/);
  const script = await fetch(`${url}/warmup-ui.js`); assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type') ?? '', /javascript/);
});
