import { test } from 'node:test';
import assert from 'node:assert/strict';
const { playResultJingle } = require('../public/result-sounds.js');

test('los resultados generan patrones distintos y respetan un audio no disponible', () => {
  const heard: number[] = [];
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const context = { state: 'running', currentTime: 0, destination: {}, createOscillator: () => ({ frequency: { setValueAtTime(value: number) { heard.push(value); } }, connect() {}, disconnect() {}, start() {}, stop() {} }), createGain: () => ({ gain: param, connect() {}, disconnect() {} }) };
  playResultJingle(context, 'victory'); const victory = heard.splice(0);
  playResultJingle(context, 'defeat'); const defeat = heard.splice(0);
  playResultJingle(context, 'draw'); const draw = heard.splice(0);
  assert.equal(victory.length, 3); assert.ok(victory[0] < victory[2]);
  assert.equal(defeat.length, 3); assert.ok(defeat[0] > defeat[2]);
  assert.equal(draw.length, 3); assert.equal(draw[0], draw[2]);
  context.state = 'suspended'; playResultJingle(context, 'victory'); assert.equal(heard.length, 0);
  playResultJingle(null, 'draw');
});
