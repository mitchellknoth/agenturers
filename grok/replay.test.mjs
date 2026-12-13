import test from 'node:test'
import assert from 'node:assert/strict'
import { encounter, sequence, newerWatch } from './replay.mjs'

const self = {
  id: 'p-1',
  name: 'Marshal',
  role: 'warden',
  sigil: 'stone',
  level: 5,
  maxHp: 90,
  xp: 240,
}
const before = {
  x: 0,
  z: 0,
  hp: 8,
  xp: 25,
  level: 1,
  kills: 1,
  rev: 4,
  sigil: null,
  guarding: true,
}
const after = { ...before, level: 2, xp: 50, kills: 2, rev: 5 }
const foe = { id: 'e-1', kind: 'wraith', name: 'wraith 2', x: 6, z: 1, hp: 6 }

test('a replay uses the historic hero and enemy, even after a respawn or another level', () => {
  const shot = encounter(self, { action: 'strike', before, after, foe, damage: 6, counter: 0 })
  assert.deepEqual(shot.start.self, { ...self, ...before })
  assert.equal(shot.start.enemies[0].hp, 6)
  assert.equal(shot.end.enemies[0].hp, 0)
  assert.equal(shot.end.self.sigil, null)
  assert.equal(shot.events.length, 1)
  assert.match(shot.summary, /\+25 XP · Level 2/)
  assert.equal(foe.hp, 6)
  assert.equal(self.xp, 240)
})

test('a lethal counter follows the outgoing mark and uses the actual loss', () => {
  const shot = encounter(self, {
    action: 'mark',
    before,
    after: { ...before, hp: 0, guarding: false },
    foe,
    damage: 3,
    counter: 8,
  })
  assert.deepEqual(shot.events, [
    { actor: 'p-1', target: 'e-1', action: 'mark', amount: 3 },
    { actor: 'e-1', target: 'p-1', action: 'strike', amount: 8 },
  ])
  assert.equal(shot.outgoing, 'Mark · 3 damage')
  assert.equal(shot.end.tactics.guarding, false)
  assert.equal(shot.end.enemies[0].hp, 3)
  assert.match(shot.summary, /−8 HP · Fallen/)
  assert.ok(shot.impact > 0 && shot.duration > shot.impact + 1)
})

test('movement aims toward the recorded end, revival cuts directly to spawn and attunement preserves identity', () => {
  const move = encounter(self, { action: 'move', before, after: { ...before, z: 12 } })
  assert.equal(move.look.z, 12)
  assert.ok(move.duration >= 12 / 16)
  const revive = encounter(self, {
    action: 'rest',
    before: { ...before, hp: 0, z: 90 },
    after: { ...after, hp: 90 },
  })
  assert.equal(revive.start.self.z, 0)
  assert.equal(revive.look, null)
  assert.match(revive.summary, /Revive · \+90 HP/)
  const equip = encounter(self, {
    action: 'attune',
    before: after,
    after: { ...after, sigil: 'ember' },
  })
  assert.equal(equip.end.self.sigil, 'ember')
  assert.equal(equip.end.self.name, 'Marshal')
  assert.match(equip.summary, /Ember/)
})

test('guard holds a surviving foe in frame until departure or defeat', () => {
  const guard = { action: 'guard', before, after: before }
  const hit = { action: 'strike', before, after, foe, damage: 3, counter: 1 }
  const shots = sequence(self, [
    hit,
    guard,
    { action: 'move', before, after },
    guard,
    { ...hit, damage: 6, counter: 0 },
    guard,
  ])
  assert.equal(shots[1].start.enemies[0].hp, 3)
  assert.equal(shots[1].events.length, 1)
  for (const i of [2, 3, 5]) assert.equal(shots[i].start.enemies.length, 0)
})

test('shared XP advances a spectator without a hero action and cannot roll back on a late poll', () => {
  const start = { ...self, rev: 2, xp: 0 }
  const award = { ...start, xp: 25 }
  assert.ok(newerWatch(start, award, 3, 2))
  assert.ok(newerWatch(start, award, 2, 3))
  assert.ok(!newerWatch(award, start, 3, 4))
  assert.ok(!newerWatch(award, award, 3, 2))
  assert.ok(newerWatch(award, award, 3, 4))
  assert.ok(!newerWatch(award, { ...award, id: 'other' }, 3, 4))
  assert.ok(!newerWatch(award, { ...award, rev: 1 }, 3, 4))
})

test('party shots render the recorded member and use that role for hit timing', () => {
  const shots = sequence(
    self,
    ['warden', 'seer', 'ranger'].map((role, i) => ({
      action: 'strike',
      turn: i + 1,
      member: { name: ['Marshal', 'Glasswing', 'Pathfinder'][i], role },
      before,
      after: { ...before, hp: 5 },
      foe,
      damage: 2,
      counter: 3,
    })),
  )
  assert.deepEqual(
    shots.map((s) => s.start.self.name),
    ['Marshal', 'Glasswing', 'Pathfinder'],
  )
  assert.deepEqual(
    shots.map((s) => s.start.self.role),
    ['warden', 'seer', 'ranger'],
  )
  assert.equal(new Set(shots.map((s) => s.start.self.id)).size, 3)
  assert.equal(shots[0].start.self.id, self.id)
  assert.ok(shots[1].impact > shots[2].impact && shots[2].impact > shots[0].impact)
  for (const [i, shot] of shots.entries()) {
    assert.deepEqual(shot.start.battle, { target: foe.id, turn: i + 1, slot: 0 })
    assert.deepEqual(shot.end.battle, shot.start.battle)
    assert.equal(shot.events[0].actor, shot.start.self.id)
    assert.equal(shot.events[1].target, shot.end.self.id)
    assert.equal(shot.start.self.maxHp, self.maxHp)
    assert.equal(shot.end.self.hp, 5)
    assert.deepEqual(shot.start.players, [])
  }
  assert.equal(shots[2].summary, 'Turn 3 · Pathfinder · Strike · 2 damage · −3 HP')
  assert.equal(shots[2].details, 'Strike · 2 damage · −3 HP')
})

test('defensive turns show guard or healing before the recorded counter makes contact', () => {
  const member = { name: 'Aegis', role: 'warden' }
  const response = { foe, damage: 4 }
  const [guard, rest] = sequence(self, [
    {
      action: 'guard',
      turn: 2,
      member,
      before: { ...before, guarding: false },
      after: { ...before, hp: 4, guarding: false },
      response,
    },
    {
      action: 'rest',
      turn: 3,
      member,
      before: { ...before, hp: 4, guarding: false },
      after: { ...before, hp: 0, guarding: false },
      heal: 12,
      response: { foe, damage: 16 },
    },
  ])
  assert.equal(guard.start.tactics.guarding, true)
  assert.equal(guard.end.tactics.guarding, false)
  assert.equal(guard.opening, 'Turn 2 · Aegis · Guard raised')
  assert.equal(rest.start.self.hp, 16)
  assert.equal(rest.end.self.hp, 0)
  assert.equal(rest.summary, 'Turn 3 · Aegis · Rest · +12 HP · −16 HP · Fallen')
  for (const [shot, action, amount, hit] of [
    [guard, 'guard', 0, 4],
    [rest, 'rest', 12, 16],
  ]) {
    assert.ok(shot.impact > 0)
    assert.deepEqual(shot.start.enemies, [foe])
    assert.deepEqual(shot.end.enemies, [foe])
    const actor = shot.start.self.id
    assert.deepEqual(shot.events, [
      { actor, target: actor, action, amount },
      { actor: foe.id, target: actor, action: 'strike', amount: hit },
    ])
  }
})

test('encounter openings, escape and roster edits never borrow a previous enemy or the live roster', () => {
  const hit = { action: 'strike', before, after, foe, damage: 1, counter: 1 }
  const battle = { target: 'e-7', turn: 1, slot: 0 }
  const travel = { ...after, x: 9, z: 12 }
  const entries = [
    { action: 'engage', before, after, battle },
    { action: 'move', before, after: travel, battle },
    { action: 'party', before, after },
    { action: 'flee', before: travel, after },
  ]
  const shots = sequence(
    self,
    entries.flatMap((entry) => [hit, entry]),
  )
  assert.deepEqual(
    shots.filter((_, i) => i % 2).map((s) => s.summary),
    [
      'Engage · e-7',
      'Travel · 15 m · Encounter Wraith 8',
      'Party updated in town',
      'Flee · Returned to town',
    ],
  )
  for (const shot of shots.filter((_, i) => i % 2)) {
    assert.deepEqual(shot.start.enemies, [])
    assert.deepEqual(shot.end.enemies, [])
  }
  assert.ok(shots[7].revive)
  assert.deepEqual(shots[7].start.self, shots[7].end.self)
  const [, outside] = sequence(self, [
    { ...hit, member: { name: 'Pathfinder', role: 'ranger' }, turn: 1 },
    { action: 'rest', before, after },
  ])
  assert.deepEqual(outside.start.enemies, [])
})

test('a replay distinguishes training, preparing a skill and spending it after a delay', () => {
  const member = { name: 'Glasswing', role: 'seer' }
  const state = { before, after: before, member }
  const [learn, rest, mark, strike] = sequence(self, [
    { before, after: before, action: 'train' },
    {
      ...state,
      action: 'rest',
      turn: 1,
      response: { foe, damage: 1 },
      heal: 5,
      setup: 'wellspring',
    },
    { ...state, action: 'mark', turn: 2, foe, damage: 4, applied: 'wellspring' },
    { ...state, action: 'strike', turn: 3, foe, damage: 6, applied: 'trace' },
  ])
  assert.equal(learn.summary, 'Training completed in town')
  assert.equal(learn.events.length, 0)
  assert.match(rest.summary, /Wellspring ready/)
  assert.match(mark.outgoing, /Wellspring.*4 damage/)
  assert.match(strike.summary, /Trace.*6 damage/)
})

test('assignments replay as town activity without a combat pose', () => {
  const shot = encounter(self, { action: 'assign', before, after: { ...before, rev: 5 } })
  assert.equal(shot.summary, 'Bot assignment updated in town')
  assert.deepEqual(shot.events, [])
})

test('replay labels both effects when Quarry benefits from a prepared attack', () => {
  const entry = { action: 'strike', foe: { ...foe, hp: 23 }, damage: 23, applied: 'challenge', passive: 'quarry',
    member: { name: 'Pathfinder', role: 'ranger' }, turn: 2, before, after }
  assert.match(encounter(self, entry).outgoing, /Challenge · Quarry · 23 damage/)
})

test('charged Rest reports only the recorded Regroup saving even with a secondary effect', () => {
  const entry = { action: 'rest', response: { foe, damage: 12 }, heal: 12, before, after,
    member: { name: 'Marshal', role: 'warden' }, turn: 3 }
  for (const key of ['applied','passive']) {
    assert.match(encounter(self,{...entry,[key]:'regroup'}).summary, /Rest · \+12 HP · Regroup.*−12 HP/)
  }
  assert.doesNotMatch(encounter(self,entry).summary,/Regroup/)
})

test('replay names the accepted opener independently of the current formation', () => {
  const opening = { action: 'engage', before, after, battle: { target: 'e-7', turn: 1, slot: 2 }, opener: 'Pathfinder' }
  const shot = encounter(self, opening)
  assert.equal(shot.summary, 'Engage · e-7 · Pathfinder opens')
  assert.deepEqual(shot.events, [])
})

test('only a demonstrated signal travels with its historical Guard, without a second damage event', () => {
  for (const signal of ['flare', 'shelter']) {
    const shot = encounter(self, {
      action: 'guard', turn: 3, member: { name: 'Aegis', role: 'warden' }, signal,
      before, after: { ...before, hp: 4, guarding: false }, response: { foe, damage: 4 },
      ...(signal === 'shelter' && { setup: 'cover' }),
    })
    assert.deepEqual(shot.events.map(e => [e.action, e.signal, e.amount]), [
      ['guard', signal, 0], ['strike', undefined, 4],
    ])
    assert.equal(shot.summary, 'Turn 3 · Aegis · Guard raised · ' +
      (signal === 'flare' ? 'Flare' : 'Shelter · Cover ready') + ' · −4 HP')
  }
})

test('a finishing companion never appears to take the captain’s trophy XP', () => {
  for (const via of ['companion_turn','act_in_world','/world/act']) {
    const shot = encounter(self, {
      via, action: 'strike', turn: 6, member: { name: 'Glasswing', role: 'seer', controlled: true },
      before: { ...before, xp: 0 }, after: { ...after, xp: 100, level: 3 },
      foe: { ...foe, id: 'e-39', name: 'Ivory Castellan' }, damage: 6,
    })
    assert.match(shot.summary, /Glasswing · Strike · 6 damage · Captain \+100 XP · Level 3/)
    assert.match(shot.details, /Captain \+100 XP · Level 3/)
    assert.doesNotMatch(shot.opening, /XP/)
  }
})
