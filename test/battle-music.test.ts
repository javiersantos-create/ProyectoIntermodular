import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('la música se activa solo bajo demanda, acelera y se detiene al pausar o desactivar', async () => {
  const timers = new Map<number, { callback: () => void; delay: number }>();
  let id = 0, notes = 0, contexts = 0;
  let audio: Audio | undefined;
  class Audio {
    state = 'running'; currentTime = 0; destination = {}; onstatechange?: () => void;
    constructor() { contexts++; audio = this; }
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
  assert.ok(audio); audio.state = 'suspended'; audio.onstatechange!(); assert.equal(timers.size, 0);
  const interruptedNotes = notes; audio.state = 'running'; audio.onstatechange!();
  assert.equal(notes, interruptedNotes + 1); assert.equal(timers.size, 1);
  audio.onstatechange!(); assert.equal(timers.size, 1, 'no duplica el bucle');
  music.setActive(false); assert.equal(timers.size, 0);
  const before = notes; music.setActive(true); assert.equal(notes, before + 1);
  assert.equal(await music.setEnabled(false), false); assert.equal(timers.size, 0);
  audio.state = 'suspended'; audio.onstatechange!(); audio.state = 'running'; audio.onstatechange!();
  assert.equal(timers.size, 0, 'no reanuda si la música fue desactivada');
});

test('la música informa del fallo si no hay audio o el navegador lo bloquea', async () => {
  const scope = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(readFileSync('public/battle-music.js', 'utf8'), scope);
  await assert.rejects(scope.createBattleMusic(undefined).setEnabled(true), /Audio no disponible/);
  class Blocked { state = 'suspended'; async resume() {} }
  await assert.rejects(scope.createBattleMusic(Blocked).setEnabled(true), /Audio bloqueado/);
});

test('el volumen ajusta las notas y el cero las silencia sin perder el ritmo', async () => {
  const timers = new Map<number, () => void>(), peaks: number[] = [];
  let id = 0, notes = 0;
  class Audio {
    state = 'running'; currentTime = 0; destination = {};
    async resume() {}
    createOscillator() { return { frequency: { setValueAtTime() {} }, connect() {}, disconnect() {}, start() { notes++; }, stop() {}, onended: null }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime(value: number) { peaks.push(value); } }, connect() {}, disconnect() {} }; }
  }
  const scope = vm.createContext({ setTimeout: (callback: () => void) => { timers.set(++id, callback); return id; }, clearTimeout: (timer: number) => timers.delete(timer) });
  vm.runInContext(readFileSync('public/battle-music.js', 'utf8'), scope);
  const music = scope.createBattleMusic(Audio);
  music.setActive(true); await music.setEnabled(true);
  assert.equal(peaks[0], 0.025);
  const tick = () => { const [key, fn] = [...timers.entries()][0]; timers.delete(key); fn(); };
  music.setVolume(0); tick(); assert.equal(notes, 1); assert.equal(timers.size, 1);
  music.setVolume(1); tick(); assert.equal(notes, 2); assert.equal(peaks[2], 0.05);
  music.setVolume(99); tick(); assert.equal(peaks[4], 0.05);
  music.setVolume(Number.NaN); tick(); assert.equal(peaks[6], 0.05);
  music.setVolume(-1); tick(); assert.equal(notes, 4); assert.equal(timers.size, 1);
  await music.setEnabled(false); assert.equal(timers.size, 0);
});
