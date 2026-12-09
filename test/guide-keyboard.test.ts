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

test('la guía bloquea atajos y las respuestas vencidas no se envían', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  const socketEvents = new Map<string, (value: any) => void>();
  const emitted: { event: string; data: any }[] = [];
  const socket = { connected: true, on: (event: string, handler: (value: any) => void) => socketEvents.set(event, handler), connect() { return this; }, disconnect() { return this; }, timeout() { return this; }, emit(event: string, data: any) { emitted.push({ event, data }); } };
  let keyboard: (event: any) => void = () => {};
  let now = 0, timerId = 0;
  const timers = new Map<number, () => void>();
  let guideOpen = false;
  const guide = { close() { guideOpen = false; }, isOpen() { return guideOpen; } };
  const document = { body: get('body'), querySelector: get, querySelectorAll: () => [], createElement: (tag: string) => { const element = new Element(); element.tagName = tag.toUpperCase(); return element; }, addEventListener(event: string, handler: (event: any) => void) { if (event === 'keydown') keyboard = handler; } };
  const scope = vm.createContext({ document, window: {}, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createBattleMusic: () => ({ setActive() {}, setHealth() {}, setRemaining() {}, setEnabled: async () => false }), createGameGuide: () => guide, fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? [] : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => now }, setTimeout: () => 1, clearTimeout() {}, setInterval: (callback: () => void) => { timers.set(++timerId, callback); return timerId; }, clearInterval: (id: number) => timers.delete(id), URLSearchParams, HTMLElement: Element });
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
  assert.match(get('#result').textContent, /Comprobando respuesta/);
  now = 10000; [...timers.values()].forEach(callback => callback());
  assert.match(get('#result').textContent, /Comprobando respuesta/, 'no muestra tiempo agotado tras enviar a tiempo');
  now = 0;
  socketEvents.get('quiz:question')!({ token: 'segunda', text: '¿Otra?', category: 'Arte', difficulty: 1, durationMs: 10000, options: ['A', 'B', 'C', 'D'] });
  now = 10000; [...timers.values()].forEach(callback => callback());
  assert.ok(get('#answers').children.every(button => button.disabled));
  assert.match(get('#result').textContent, /Tiempo agotado/);
  keyboard(event); assert.equal(emitted.filter(item => item.event === 'quiz:answer').length, 1);
  socketEvents.get('quiz:question')!({ token: 'tercera', text: '¿Más?', category: 'Arte', difficulty: 1, durationMs: 10000, options: ['A', 'B', 'C', 'D'] });
  now = 20000; get('#answers').children[0].click();
  assert.equal(emitted.filter(item => item.event === 'quiz:answer').length, 1, 'no envía tras vencer aunque el temporizador no haya actualizado');
  assert.ok(get('#answers').children.every(button => button.disabled));
  socketEvents.get('quiz:result')!({ outcome: 'timeout', correctAnswer: 'B' });
  assert.match(get('#result').textContent, /Respuesta: B/);
});
