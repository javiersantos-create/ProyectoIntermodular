import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

class Element {
  hidden = false; disabled = false; textContent = ''; className = ''; value: unknown; max: unknown; type = ''; src = ''; alt = ''; tagName = 'DIV'; isContentEditable = false;
  dataset: Record<string, string> = {}; style: Record<string, string> = {}; children: Element[] = []; offsetWidth = 0;
  private listeners = new Map<string, () => void>();
  classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
  addEventListener(event: string, handler: () => void) { this.listeners.set(event, handler); }
  click() { if (!this.disabled) this.listeners.get('click')?.(); }
  setAttribute() {} replaceChildren() { this.children = []; }
  append(...children: Element[]) { this.children.push(...children); } appendChild(child: Element) { this.children.push(child); }
  querySelector() { return new Element(); }
  querySelectorAll(selector: string) { return selector === 'button' ? this.children.filter(child => child.tagName === 'BUTTON') : []; }
}

test('los errores al usar comodines y especial permanecen visibles y permiten reintentar', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  const handlers = new Map<string, (value: any) => void>();
  const callbacks = new Map<string, (error: Error | null, result?: any) => void>();
  const socket = { connected: true, on: (event: string, handler: (value: any) => void) => handlers.set(event, handler), connect() { return this; }, disconnect() { return this; }, timeout() { return this; }, emit(event: string, ...args: any[]) { callbacks.set(event, args[args.length - 1]); } };
  const document = { body: get('body'), querySelector: get, querySelectorAll: () => [], createElement: (tag: string) => { const element = new Element(); element.tagName = tag.toUpperCase(); return element; }, addEventListener() {} };
  const scope = vm.createContext({ document, window: {}, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createBattleMusic: () => ({ setActive() {}, setHealth() {}, setRemaining() {}, setEnabled: async () => false }), createGameGuide: () => ({ close() {}, isOpen: () => false }), fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? [] : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => 0 }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URLSearchParams, HTMLElement: Element });
  vm.runInContext(readFileSync('public/stage-effects.js', 'utf8'), scope);
  vm.runInContext(readFileSync('public/app.js', 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  handlers.get('match:started')!({ players: [], durationMs: 180000 });
  const state = { inventory: ['shield'], shield: false, lifesteal: false, completed: [], specialty: 'Arte', specialtyCorrect: 0, ultimateReady: true, ultimateUsed: false, fogRemainingMs: 0 };
  handlers.get('game:private')!(state);
  assert.match(get('#ultimate-button').textContent, /Especial listo/);
  get('#powerups').children[0].click();
  callbacks.get('powerup:use')!(null, { ok: false, error: 'Comodín no disponible.' });
  assert.equal(get('#power-status').textContent, 'Comodín no disponible.');
  assert.equal(get('#powerups').children[0].disabled, false);
  get('#ultimate-button').click();
  callbacks.get('ultimate:use')!(new Error('sin conexión'));
  assert.equal(get('#power-status').textContent, 'No se pudo lanzar el especial.');
  assert.equal(get('#ultimate-button').disabled, false);
  handlers.get('game:private')!(state);
  assert.equal(get('#power-status').textContent, '');
});
