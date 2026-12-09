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

test('el enlace rellena la sala sin entrar y permite copiar otra invitación', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  const calls: string[] = []; let copied = ''; let fail = false;
  const socket = { connected: true, on() {}, connect() { return this; }, disconnect() { return this; }, timeout() { return this; }, emit(event: string) { calls.push(event); } };
  const document = { body: get('body'), querySelector: get, querySelectorAll: () => [], createElement: () => new Element(), addEventListener() {} };
  const scope = vm.createContext({ document, window: { location: { search: '?sala=abc234', href: 'https://juego.example/?otro=privado#fragmento' } }, navigator: { clipboard: { async writeText(value: string) { if (fail) throw new Error('denegado'); copied = value; } } }, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createBattleMusic: () => ({ setActive() {}, setHealth() {}, setRemaining() {}, setEnabled: async () => false }), createGameGuide: () => ({ close() {}, isOpen: () => false }), fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? [] : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => 0 }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URL, URLSearchParams, HTMLElement: Element });
  vm.runInContext(readFileSync('public/stage-effects.js', 'utf8'), scope);
  vm.runInContext(readFileSync('public/room-invite.js', 'utf8'), scope);
  vm.runInContext(readFileSync('public/app.js', 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('#mode').value, 'private-join'); assert.equal(get('#private-code').value, 'ABC234');
  assert.equal(get('#private-code-field').hidden, false); assert.ok(!calls.includes('join'));
  get('#room-code').textContent = 'DEF234'; get('#copy-room-link').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(copied, 'https://juego.example/?sala=DEF234'); assert.match(get('#copy-room-message').textContent, /Enlace copiado/);
  fail = true; get('#copy-room-link').click(); await new Promise(resolve => setImmediate(resolve));
  assert.match(get('#copy-room-message').textContent, /Comparte el código/);
});
