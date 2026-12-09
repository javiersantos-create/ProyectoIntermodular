import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

class Element {
  hidden = false; disabled = false; textContent = ''; className = ''; value: unknown; max: unknown; type = ''; src = ''; alt = '';
  dataset: Record<string, string> = {}; style: Record<string, string> = {}; children: Element[] = []; offsetWidth = 0;
  classes = new Set<string>();
  classList = { add: (...values: string[]) => values.forEach(value => this.classes.add(value)), remove: (...values: string[]) => values.forEach(value => this.classes.delete(value)), toggle: (value: string, force?: boolean) => { const add = force ?? !this.classes.has(value); if (add) this.classes.add(value); else this.classes.delete(value); return add; } };
  addEventListener() {} setAttribute() {} replaceChildren() { this.children = []; }
  append(...children: Element[]) { this.children.push(...children); } appendChild(child: Element) { this.children.push(child); }
  querySelector() { return new Element(); }
  querySelectorAll(selector: string) { return selector === '.fighter' ? this.children.filter(child => child.className === 'fighter') : []; }
}

test('el especial y la victoria destacan solo en el escenario propio y se reinician', async () => {
  const elements = new Map<string, Element>();
  const get = (selector: string) => { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector)!; };
  get('#combat').hidden = true; get('#arena-flair').hidden = true;
  let guideCloses = 0;
  const musicActive: boolean[] = []; let musicHealth: unknown; let musicRemaining = -1;
  const handlers = new Map<string, (value: any) => void>();
  const socket = { connected: true, on: (event: string, handler: (value: any) => void) => handlers.set(event, handler), connect() { return this; }, disconnect() { return this; }, timeout() { return this; }, emit() {} };
  const roster = [{ id: 'atlas', name: 'Atlas', category: 'Geografía', imageUrl: '/a.jpg', stageUrl: '/atlas' }, { id: 'lexia', name: 'Lexia', category: 'Literatura', imageUrl: '/b.jpg', stageUrl: '/lexia' }];
  const document = { body: get('body'), querySelector: get, querySelectorAll: () => [], createElement: () => new Element(), addEventListener() {} };
  const scope = vm.createContext({ document, window: {}, io: () => socket, createWarmupUI: () => ({ hide() {}, show() {} }), createBattleMusic: () => ({ setActive(value: boolean) { musicActive.push(value); }, setHealth(value: unknown) { musicHealth = value; }, setRemaining(value: number) { musicRemaining = value; }, setEnabled: async () => false }), createGameGuide: () => ({ close() { guideCloses++; }, isOpen: () => false }), fetch: async (url: string) => ({ ok: true, json: async () => url === '/api/characters' ? roster : { user: null, guestTrialAvailable: true } }), sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, performance: { now: () => 0 }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, URLSearchParams, HTMLElement: Element });
  vm.runInContext(readFileSync(path.resolve('public/stage-effects.js'), 'utf8'), scope);
  vm.runInContext(readFileSync(path.resolve('public/app.js'), 'utf8'), scope);
  await new Promise(resolve => setImmediate(resolve));
  const players = [{ id: 'uno', name: 'Ana', characterId: 'atlas', health: 100, streak: 0 }, { id: 'dos', name: 'Pau', characterId: 'lexia', health: 50, streak: 0 }];
  const emit = (event: string, value: unknown) => { const handler = handlers.get(event); assert.ok(handler, event); handler(value); };
  emit('match:started', { stageUrl: '/atlas', players, durationMs: 180000 });
  assert.equal(guideCloses, 1, 'cierra la guía al comenzar');
  assert.deepEqual(musicActive, [true]); assert.equal(musicHealth, players); assert.equal(musicRemaining, 180000);
  const healthRows = get('#health-bars').children;
  assert.equal(healthRows.length, 2); assert.equal(healthRows[0].children[0].children[0].textContent, '♥');
  assert.match(healthRows[0].children[0].children[1].textContent, /Vida de Ana/);
  const critical = players.map(player => player.id === 'dos' ? { ...player, health: 25 } : player);
  emit('match:health', { players: critical, attackerId: 'uno', damage: 0, blocked: false });
  assert.equal(get('#health-bars').children[0].className, 'health-row');
  assert.equal(get('#health-bars').children[1].className, 'health-row critical');
  assert.match(get('#health-bars').children[1].children[0].children[1].textContent, /25 \/ 100.*Vida crítica/);
  const recovered = players.map(player => player.id === 'dos' ? { ...player, health: 26 } : player);
  emit('match:health', { players: recovered, attackerId: 'uno', damage: 0, blocked: false });
  assert.equal(get('#health-bars').children[1].className, 'health-row');
  assert.doesNotMatch(get('#health-bars').children[1].children[0].children[1].textContent, /Vida crítica/);
  emit('match:health', { players, attackerId: 'uno', ultimate: true, damage: 25, blocked: false });
  assert.equal(get('#arena').classes.has('home-ultimate'), true);
  assert.equal(get('#combat-impact').hidden, false);
  assert.match(get('#combat-impact').className, /impact-right/);
  assert.match(get('#combat-impact').className, /impact-special/);
  assert.equal(get('#combat-impact').textContent, '−25');
  const figures = get('#fighters').children;
  assert.equal(figures[0].classes.has('fighter-attacking'), true);
  assert.equal(figures[1].classes.has('fighter-hit'), true);
  assert.equal(get('#arena-flair').hidden, false); assert.match(get('#arena-flair').textContent, /escenario/);
  emit('match:health', { players, attackerId: 'dos', damage: 0, blocked: true });
  assert.match(get('#combat-impact').className, /impact-left/);
  assert.match(get('#combat-impact').className, /impact-blocked/);
  assert.equal(get('#combat-impact').textContent, '¡BLOQUEO!');
  assert.equal(figures[1].classes.has('fighter-attacking'), true);
  assert.equal(figures[0].classes.has('fighter-blocking'), true);
  emit('match:finished', { players, winnerId: 'uno', reason: 'ko', stats: [], rematchAllowed: false });
  assert.equal(guideCloses, 2, 'cierra la guía al finalizar'); assert.equal(musicActive.at(-1), false);
  assert.equal(get('#arena').classes.has('home-finale'), true); assert.match(get('#match-result').textContent, /Victoria en su escenario/);
  emit('match:started', { stageUrl: '/lexia', players, durationMs: 180000 });
  assert.equal(get('#arena').classes.has('home-finale'), false);
  assert.equal(get('#combat-impact').hidden, true);
  emit('match:health', { players, attackerId: 'uno', ultimate: true, damage: 25, blocked: false });
  assert.equal(get('#arena').classes.has('home-ultimate'), false); assert.equal(get('#arena-flair').hidden, true);
  emit('match:finished', { players, winnerId: 'uno', reason: 'ko', stats: [], rematchAllowed: false });
  emit('match:paused', { message: 'El rival se ha desconectado.' });
  assert.equal(guideCloses, 5, 'cierra la guía si el rival se desconecta'); assert.equal(musicActive.at(-1), false);
  assert.equal(get('#combat-connection').hidden, false);
  assert.match(get('#combat-connection').textContent, /El rival se ha desconectado/);
  emit('disconnect', undefined); assert.equal(guideCloses, 6, 'cierra la guía al perder la conexión propia');
  assert.equal(get('#arena').classes.has('home-finale'), false); assert.doesNotMatch(get('#match-result').textContent, /Victoria en su escenario/);
});
