import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

class Element {
  hidden = false; disabled = false; textContent = ''; className = ''; value: unknown; max: unknown; type = ''; src = ''; alt = ''; tagName = 'DIV'; isContentEditable = false;
  dataset: Record<string, string> = {}; style: Record<string, string> = {}; children: Element[] = []; offsetWidth = 0;
  private listeners = new Map<string, () => void>();
  classList = { add() {}, remove() {}, toggle() {} };
  addEventListener(event: string, handler: () => void) { this.listeners.set(event, handler); }
  click() { if (!this.disabled) this.listeners.get('click')?.(); }
  setAttribute() {} replaceChildren() { this.children = []; }
  append(...children: Element[]) { this.children.push(...children); } appendChild(child: Element) { this.children.push(child); }
  querySelector() { return new Element(); }
  querySelectorAll(selector: string) { return selector === 'button' ? this.children.filter(child => child.tagName === 'BUTTON') : []; }
}

test('la guía abierta impide responder con teclas y al cerrarla se recupera el atajo', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  const socketEvents = new Map<string, (value: any) => void>();
  const emitted: { event: string; data: any }[] = [];
  const socket = { connected: true, on: (event: string, handler: (value: any) => void) => socketEvents.set(event, handler), connect() { return this; }, disconnect() { return this; }, timeout() { return this; }, emit(event: string, data: any) { emitted.push({ event, data }); } };
  let keyboard: (event: any) => void = () => {};
  let guideOpen = false;
  const guide = { close() { guideOpen = false; }, isOpen() { return guideOpen; } };
  const document = { body: get('body'), querySelector: get, querySelectorAll: () => [], createElement: (tag: string) => { const element = new Element(); element.tagName = tag.toUpperCase(); return element; }, addEventListener(event: string, handler: (event: any) => void) { if (event === 'keydown') keyboard = handler; } };
  const scope = vm.createContext({ document, window: {}, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createGameGuide: () => guide, fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? [] : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => 0 }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URLSearchParams, HTMLElement: Element });
  vm.runInContext(readFileSync('public/stage-effects.js', 'utf8'), scope);
  vm.runInContext(readFileSync('public/app.js', 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  socketEvents.get('match:started')!({ players: [], durationMs: 180000 });
  socketEvents.get('quiz:question')!({ token: 'pregunta', text: '¿Pregunta?', category: 'Arte', difficulty: 1, durationMs: 10000, options: ['A', 'B', 'C', 'D'] });
  const event = { key: '1', target: new Element(), preventDefault() {} };
  guideOpen = true; keyboard(event);
  assert.equal(emitted.filter(item => item.event === 'quiz:answer').length, 0);
  guide.close(); keyboard(event);
  const answers = emitted.filter(item => item.event === 'quiz:answer');
  assert.equal(answers.length, 1); assert.equal(answers[0].data.index, 0); assert.equal(answers[0].data.token, 'pregunta');
});
