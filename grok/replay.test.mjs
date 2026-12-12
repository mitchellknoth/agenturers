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
