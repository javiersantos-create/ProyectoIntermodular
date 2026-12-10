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
  focus() {}
  setAttribute() {} replaceChildren() { this.children = []; }
  append(...children: Element[]) { this.children.push(...children); } appendChild(child: Element) { this.children.push(child); }
  querySelector() { return new Element(); }
  querySelectorAll(selector: string) { return selector === 'button' ? this.children.filter(child => child.tagName === 'BUTTON') : []; }
}

test('la revancha permite reintentar sin aceptar respuestas tardías o duplicadas', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  const handlers = new Map<string, (value: any) => void>();
  const callbacks: Array<(error: Error | null, result?: any) => void> = [];
  let joinReply: (error: null, value: object) => void = () => {};
  let now = 0;
  const socket = { connected: true, on(event: string, handler: (value: any) => void) { handlers.set(event, handler); }, connect() { return this; }, disconnect() { return this; }, timeout() { return this; }, emit(event: string, ...args: any[]) { if (event === 'join') joinReply = args[args.length - 1]; if (event === 'rematch:accept') callbacks.push(args[args.length - 1]); } };
  const document = { body: get('body'), querySelector: get, querySelectorAll: () => [], createElement: () => new Element(), addEventListener() {} };
  const scope = vm.createContext({ document, window: {}, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createBattleMusic: () => ({ setActive() {}, setHealth() {}, setRemaining() {}, setEnabled: async () => false }), createGameGuide: () => ({ close() {}, isOpen: () => false }), fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? [] : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => now }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URLSearchParams, HTMLElement: Element });
  vm.runInContext(readFileSync('public/stage-effects.js', 'utf8'), scope);
  vm.runInContext(readFileSync('public/app.js', 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  get('#join-form').dispatch('submit', { preventDefault() {} });
  joinReply(null, { ok: true, id: 'me', secret: 'token', roomCode: null });
  const start = () => handlers.get('match:started')!({ players: [], durationMs: 180000 });
  const finish = () => handlers.get('match:finished')!({ players: [], stats: [], reason: 'time', winnerId: null, rematchAllowed: true, rematchMs: 15000 });
  start(); finish();
  assert.equal(get('#match-summary').hidden, true, 'las estadísticas empiezan cerradas');
  get('#show-stats').click(); assert.equal(get('#match-summary').hidden, false);
  get('#summary-close').click(); assert.equal(get('#match-summary').hidden, true);
  get('#rematch-accept').click(); assert.equal(get('#rematch-accept').disabled, true);
  callbacks[0](new Error('timeout'));
  assert.equal(get('#rematch-accept').disabled, false); assert.match(get('#rematch-message').textContent, /Inténtalo de nuevo/);
  get('#rematch-accept').click(); callbacks[1](null, { ok: false, error: 'Revancha no disponible.' });
  assert.equal(get('#rematch-accept').disabled, false); assert.match(get('#rematch-message').textContent, /Revancha no disponible/);
  get('#rematch-accept').click(); handlers.get('rematch:status')!({ accepted: ['me'] });
  callbacks[2](new Error('timeout'));
  assert.equal(get('#rematch-accept').disabled, true); assert.match(get('#rematch-message').textContent, /Has aceptado/);
  start(); finish(); get('#rematch-accept').click();
  now = 15000; callbacks[3](new Error('timeout'));
  assert.equal(get('#rematch-accept').disabled, true, 'no se reactiva al terminar el plazo');
  now = 0; start(); finish(); get('#rematch-accept').click();
  start(); finish(); callbacks[4](new Error('timeout'));
  assert.equal(get('#rematch-accept').disabled, false); assert.doesNotMatch(get('#rematch-message').textContent, /Inténtalo de nuevo/);
  get('#rematch-accept').click(); handlers.get('session:closed')!({ reason: 'Terminado' }); callbacks[5](new Error('timeout'));
  assert.equal(get('#rematch').hidden, true); assert.doesNotMatch(get('#rematch-message').textContent, /Inténtalo de nuevo/);
});
