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
  input() { this.listeners.get('input')?.(); }
  setAttribute() {} replaceChildren() { this.children = []; }
  append(...children: Element[]) { this.children.push(...children); } appendChild(child: Element) { this.children.push(child); }
  querySelector() { return new Element(); }
  querySelectorAll(selector: string) { return selector === 'button' ? this.children.filter(child => child.tagName === 'BUTTON') : []; }
}

test('el volumen de música se sincroniza entre menú y combate', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  const sliders = [new Element(), new Element()]; sliders.forEach(slider => { slider.value = '50'; });
  const changes: number[] = [];
  const socket = { connected: true, on() {}, connect() { return this; }, disconnect() { return this; }, timeout() { return this; }, emit() {} };
  const document = { body: get('body'), querySelector: get, querySelectorAll: (selector: string) => selector === '.music-volume' ? sliders : [], createElement: () => new Element(), addEventListener() {} };
  const music = { setActive() {}, setHealth() {}, setRemaining() {}, setEnabled: async () => false, setVolume(value: number) { changes.push(value); } };
  const scope = vm.createContext({ document, window: {}, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createBattleMusic: () => music, createGameGuide: () => ({ close() {}, isOpen: () => false }), fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? [] : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => 0 }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URLSearchParams, HTMLElement: Element });
  vm.runInContext(readFileSync('public/stage-effects.js', 'utf8'), scope);
  vm.runInContext(readFileSync('public/app.js', 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  sliders[0].value = '20'; sliders[0].input();
  assert.deepEqual(changes, [0.2]); assert.equal(sliders[1].value, '20');
  sliders[1].value = '0'; sliders[1].input();
  assert.deepEqual(changes, [0.2, 0]); assert.equal(sliders[0].value, '0');
});
