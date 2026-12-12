import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pilots } from './pilots.mjs'
import {
  watchfireChoice,
  watchfireMove,
  watchfireOrder,
  watchfireTown,
} from './watchfire-choice.mjs'

const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
const rev = Number.MAX_SAFE_INTEGER
const binding = '12345678'.repeat(8)
function town(p = pilots[0]) {
  const self = {
    ...p,
    id,
    rev,
    level: 3,
    hp: 81,
    x: 0,
    z: 0,
    style: 'PRIVATE',
    label: 'PRIVATE',
    token: 'PRIVATE',
  }
  return {
    self,
    party: [self],
    town: 'Cinderwatch',
    battle: null,
    actions: ['train'],
    tactics: {
      watchfire: { kind: null, learnedRev: null, canTrain: true, formation: {} },
    },
  }
}
function battle(p) {
  const s = town(p)
  const guardBasis = { captain: id, rev, target: 'e-40', hp: 120, cost: 6, binding }
  return {
    ...s,
    town: null,
    battle: { slot: 0, target: 'e-40' },
    actions: ['guard'],
    tactics: { watchfire: { kind: 'shelter', learnedRev: 28, canTrain: false, formation: {} } },
    enemies: [
      {
        id: 'e-40',
        name: 'PRIVATE',
        hp: 120,
        forecast: { charged: true, guardedDamage: 6, guardBasis },
      },
    ],
  }
}

test('original Bot can decide from a public town or captain turn without disclosing a lesson', () => {
  for (const p of pilots) {
    for (const s of [town(p), battle(p)]) {
      const text = watchfireOrder(s)
      assert.ok(text && text.length <= 1000, p.name + ' ' + text?.length)
      assert.ok(text.includes(p.style))
      assert.ok(text.includes('expectedHero="' + id + '"'))
      assert.ok(text.includes('rev=' + rev))
      assert.ok(!text.includes(binding))
      assert.match(text, /expectedHero=.*inspect_world.*act_in_world once.*Reinspect/)
      assert.doesNotMatch(text, /PRIVATE|enter_world|companion_turn/)
      const state = structuredClone(s)
      delete state.tactics.watchfire
      assert.equal(watchfireOrder(state), text)
      assert.equal(watchfireChoice(state), null)
      for (const change of [
        { level: 2 },
        { hp: 0 },
        { id: id + ' BAD' },
        { rev: '0' },
        { name: 'PRIVATE' },
        { role: 'PRIVATE' },
      ]) {
        const invalid = { ...state, self: { ...state.self, ...change } }
        assert.equal(watchfireOrder(invalid), null)
      }
    }
  }
})

test('Watchfire learning offers only a different valid lesson in a real town', () => {
  const s = town()
  assert.ok(watchfireTown(s))
  const selected = watchfireChoice(s)
  assert.deepEqual(watchfireMove(selected, 'flare'), { action: 'train', rev, watchfire: 'flare' })
  assert.equal(watchfireMove(selected, 'bad'), null)
  s.tactics.watchfire = { ...s.tactics.watchfire, kind: 'shelter', learnedRev: 3 }
  assert.equal(watchfireMove(watchfireChoice(s), 'shelter'), null)
  s.tactics.watchfire.canTrain = false
  assert.equal(watchfireChoice(s), null)
  s.self.x = 7
  assert.equal(watchfireOrder(s), null)
})

test('only an own-seat live quote can prepare a signal and every exchanged fact invalidates it', () => {
  const s = battle()
  const choice = watchfireChoice(s)
  const quote = s.enemies[0].forecast.guardBasis
  assert.deepEqual(watchfireMove(choice, 'shelter'), {
    action: 'guard',
    rev,
    signal: { ...quote, kind: 'shelter', learnedRev: 28 },
  })
  assert.equal(watchfireMove(choice, 'flare'), null)
  for (const edit of [
    (x) => (x.battle.slot = 1),
    (x) => (x.party[0].controlled = true),
    (x) => (x.self.hp = 6),
    (x) => (x.tactics.guarding = true),
    (x) => x.enemies[0].hp--,
    (x) => (x.enemies[0].forecast.charged = false),
    (x) => (x.enemies[0].forecast.guardBasis.binding = 'bad'),
    (x) => (x.enemies[0].forecast.guardBasis.captain = 'bad'),
    (x) => x.enemies[0].forecast.guardBasis.cost++,
    (x) => x.self.rev--,
    (x) => (x.battle.target = 'e-43'),
  ]) {
    const changed = structuredClone(s)
    edit(changed)
    assert.equal(watchfireChoice(changed), null)
    assert.equal(watchfireOrder(changed), null)
  }
  s.enemies[0].distance = 8.34
  s.enemies[0].markedMs = 3999
  s.tactics.cooldownMs = 32
  assert.deepEqual(watchfireChoice(s), choice)
  quote.binding = 'f'.repeat(64)
  assert.notDeepEqual(watchfireChoice(s), choice)
  assert.equal(choice.signal.binding, binding)
})
