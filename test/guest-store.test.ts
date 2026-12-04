import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AccountStore } from '../src/accounts';

test('la prueba de invitado se consume una vez y las operaciones son atómicas', () => {
  const store = new AccountStore(':memory:');
  const a = store.createGuestTrial(), b = store.createGuestTrial();
  assert.equal(store.guestTrialAvailable(a), true);
  assert.equal(store.consumeGuestTrials([a, a]), false);
  assert.equal(store.consumeGuestTrials([a, 'invalido']), false);
  assert.equal(store.guestTrialAvailable(a), true);
  assert.equal(store.consumeGuestTrials([a, b]), true);
  assert.equal(store.guestTrialKnown(a), true);
  assert.equal(store.guestTrialAvailable(a), false);
  assert.equal(store.consumeGuestTrials([a]), false);
  store.close();
});
