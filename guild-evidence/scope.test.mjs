import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesScope} from './scope.mjs';
test('receipt for one player cannot be used for another player', () => {
  assert.equal(matchesScope({subject:'alice', trialId:'recovery'}, {subject:'bob', trialId:'recovery'}), false);
});
