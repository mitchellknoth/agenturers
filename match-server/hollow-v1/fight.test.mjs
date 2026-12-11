import test from 'node:test'
import assert from 'node:assert/strict'
import {apply, replay, startFight} from './fight.mjs'

test('replaying a reviewed party records exactly the live copy IDs', () => {
  const party = {strike:'reviewed-copy'}, loadout = {mode:'casual'}
  const actions = ['mark','strike','end']
  const live = actions.reduce((state, action) => apply(state, action, loadout, party), startFight())
  assert.deepEqual(live.played, ['copy-giltwing','reviewed-copy'])
  assert.deepEqual(replay(actions, loadout, party), live)
})
