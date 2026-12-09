import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

class Element {
  hidden = false; disabled = false; textContent = ''; className = ''; value: unknown; max: unknown; type = ''; src = ''; alt = ''; tagName = 'DIV'; isContentEditable = false;
  dataset: Record<string, string> = {}; style: Record<string, string> = {}; children: Element[] = []; offsetWidth = 0;
  private listeners = new Map<string, (...args: any[]) => void>();
  classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
  addEventListener(event: string, handler: (...args: any[]) => void) { this.listeners.set(event, handler); }
  click() { if (!this.disabled) this.listeners.get('click')?.(); }
  dispatch(event: string, value: unknown) { this.listeners.get(event)?.(value); }
  setAttribute() {} replaceChildren() { this.children = []; }
  append(...children: Element[]) { this.children.push(...children); } appendChild(child: Element) { this.children.push(child); }
  private cached?: Element;
  querySelector() { return this.cached ??= new Element(); }
  querySelectorAll(selector: string) { return selector === 'button' ? this.children.filter(child => child.tagName === 'BUTTON') : []; }
}

test('una entrada sin confirmación reinicia la conexión y permite reintentar', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  const handlers = new Map<string, (...args: any[]) => void>();
  const callbacks: Array<(error: Error | null, result?: any) => void> = [];
  let disconnects = 0;
  const socket = { connected: false, on(event: string, handler: (...args: any[]) => void) { handlers.set(event, handler); }, connect() { this.connected = true; handlers.get('connect')?.(); return this; }, disconnect() { this.connected = false; disconnects++; handlers.get('disconnect')?.(); return this; }, timeout() { return this; }, emit(event: string, ...args: any[]) { if (event === 'join') callbacks.push(args[args.length - 1]); } };
  const document = { body: get('body'), querySelector: get, querySelectorAll: () => [], createElement: () => new Element(), addEventListener() {} };
  const scope = vm.createContext({ document, window: {}, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createBattleMusic: () => ({ setActive() {}, setHealth() {}, setRemaining() {}, setEnabled: async () => false }), createGameGuide: () => ({ close() {}, isOpen: () => false }), fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? [] : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => 0 }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URLSearchParams, HTMLElement: Element });
  vm.runInContext(readFileSync('public/stage-effects.js', 'utf8'), scope);
  vm.runInContext(readFileSync('public/app.js', 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  const form = get('#join-form'), button = form.querySelector();
  form.dispatch('submit', { preventDefault() {} }); assert.equal(callbacks.length, 1); assert.equal(button.disabled, true);
  callbacks[0](new Error('timeout')); await new Promise(resolve => setImmediate(resolve));
  assert.equal(disconnects, 1); assert.equal(button.disabled, false); assert.match(get('#message').textContent, /No se pudo confirmar la entrada/);
  form.dispatch('submit', { preventDefault() {} }); assert.equal(callbacks.length, 2);
  callbacks[0](null, { ok: true, id: 'antiguo', secret: 'antiguo' });
  assert.equal(form.hidden, false, 'ignora la respuesta de la solicitud anterior');
  callbacks[1](null, { ok: true, id: 'nuevo', secret: 'nuevo', roomCode: null });
  assert.equal(form.hidden, true); assert.equal(get('#character-select').hidden, false);
});

test('una desconexión durante la entrada invalida la confirmación anterior', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  const handlers = new Map<string, (...args: any[]) => void>();
  const callbacks: Array<(error: Error | null, result?: any) => void> = [];
  const socket = { connected: false, on(event: string, handler: (...args: any[]) => void) { handlers.set(event, handler); }, connect() { this.connected = true; handlers.get('connect')?.(); return this; }, disconnect() { this.connected = false; handlers.get('disconnect')?.(); return this; }, timeout() { return this; }, emit(event: string, ...args: any[]) { if (event === 'join') callbacks.push(args[args.length - 1]); } };
  const document = { body: get('body'), querySelector: get, querySelectorAll: () => [], createElement: () => new Element(), addEventListener() {} };
  const scope = vm.createContext({ document, window: {}, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createBattleMusic: () => ({ setActive() {}, setHealth() {}, setRemaining() {}, setEnabled: async () => false }), createGameGuide: () => ({ close() {}, isOpen: () => false }), fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? [] : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => 0 }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URLSearchParams, HTMLElement: Element });
  vm.runInContext(readFileSync('public/stage-effects.js', 'utf8'), scope);
  vm.runInContext(readFileSync('public/app.js', 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  const form = get('#join-form'), button = form.querySelector();
  form.dispatch('submit', { preventDefault() {} }); assert.equal(callbacks.length, 1);
  socket.disconnect(); socket.connect(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(button.disabled, false); assert.match(get('#message').textContent, /Se interrumpió la entrada/);
  callbacks[0](null, { ok: true, id: 'antiguo', secret: 'antiguo' }); assert.equal(form.hidden, false);
  form.dispatch('submit', { preventDefault() {} }); assert.equal(callbacks.length, 2);
  callbacks[1](null, { ok: true, id: 'nuevo', secret: 'nuevo', roomCode: null }); assert.equal(form.hidden, true);
});
