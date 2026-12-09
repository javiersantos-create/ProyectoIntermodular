import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('la música se activa solo bajo demanda, acelera y se detiene al pausar o desactivar', async () => {
  const timers = new Map<number, { callback: () => void; delay: number }>();
  let id = 0, notes = 0, contexts = 0;
  class Audio {
    state = 'running'; currentTime = 0; destination = {};
    constructor() { contexts++; }
    async resume() {}
    createOscillator() { return { type: '', frequency: { setValueAtTime() {} }, connect() {}, disconnect() {}, start() { notes++; }, stop() {}, onended: null }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
  }
  const scope = vm.createContext({ setTimeout: (callback: () => void, delay: number) => { timers.set(++id, { callback, delay }); return id; }, clearTimeout: (timer: number) => timers.delete(timer) });
  vm.runInContext(readFileSync('public/battle-music.js', 'utf8'), scope);
  const music = scope.createBattleMusic(Audio);
  music.setActive(true); assert.equal(contexts, 0); assert.equal(notes, 0);
  assert.equal(await music.setEnabled(true), true); assert.equal(notes, 1);
  const tick = () => { const [key, timer] = [...timers.entries()][0]; timers.delete(key); timer.callback(); return [...timers.values()][0].delay; };
  assert.equal([...timers.values()][0].delay, 380);
  music.setHealth([{ health: 50 }, { health: 90 }]); assert.equal(tick(), 300);
  music.setHealth([{ health: 25 }, { health: 90 }]); assert.equal(tick(), 230);
  music.setHealth([{ health: 100 }]); music.setRemaining(60000); assert.equal(tick(), 300);
  music.setRemaining(30000); assert.equal(tick(), 230);
  music.setActive(false); assert.equal(timers.size, 0);
  const before = notes; music.setActive(true); assert.equal(notes, before + 1);
  assert.equal(await music.setEnabled(false), false); assert.equal(timers.size, 0);
});

test('la música informa del fallo si no hay audio o el navegador lo bloquea', async () => {
  const scope = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(readFileSync('public/battle-music.js', 'utf8'), scope);
  await assert.rejects(scope.createBattleMusic(undefined).setEnabled(true), /Audio no disponible/);
  class Blocked { state = 'suspended'; async resume() {} }
  await assert.rejects(scope.createBattleMusic(Blocked).setEnabled(true), /Audio bloqueado/);
});
