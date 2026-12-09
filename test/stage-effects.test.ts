import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const context = vm.createContext({});
vm.runInContext(readFileSync(path.resolve('public/stage-effects.js'), 'utf8'), context);
const isHomeStage = context.isHomeStage as (players: unknown, id: unknown, characters: unknown, stage: unknown) => boolean;
const characters = [{ id: 'atlas', stageUrl: '/atlas' }, { id: 'lexia', stageUrl: '/lexia' }];
const players = [{ id: 'uno', characterId: 'atlas' }, { id: 'dos', characterId: 'lexia' }];

test('el efecto propio se determina por el personaje y el escenario activos', () => {
  assert.equal(isHomeStage(players, 'uno', characters, '/atlas'), true);
  assert.equal(isHomeStage(players, 'dos', characters, '/atlas'), false);
  assert.equal(isHomeStage(players, 'dos', characters, '/lexia'), true);
  assert.equal(isHomeStage(players, 'uno', characters, '/neutral'), false);
  assert.equal(isHomeStage([{ id: 'uno', characterId: 'atlas' }, { id: 'dos', characterId: 'atlas' }], 'dos', characters, '/atlas'), true);
});

test('datos ausentes no activan por error el efecto de escenario propio', () => {
  assert.equal(isHomeStage(players, 'otro', characters, '/atlas'), false);
  assert.equal(isHomeStage(players, 'uno', characters, null), false);
  assert.equal(isHomeStage(null, 'uno', characters, '/atlas'), false);
  assert.equal(isHomeStage(players, 'uno', [], '/atlas'), false);
});
