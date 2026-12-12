import { test } from 'node:test'
import assert from 'node:assert/strict'
import { actionBrief } from './world-api.mjs'

test('brief keeps decision targets, nearby options and trophy state without repeating other players or the feed', () => {
  const foes = [
    { id: 'distant', hp: 3, distance: 31 },
    { id: 'guardian', hp: 120, distance: 45 },
    { id: 'moving', hp: 3, distance: 9, inRange: true, forecast: { strikeDamage: 3 } },
    { id: 'fallen', hp: 0, distance: 2, inRange: true },
    { id: 'nearest', hp: 4, distance: 5, inRange: true },
    { id: 'third', hp: 11, distance: 10, inRange: true },
    { id: 'previous', hp: 0, distance: 22 }
  ]
  const snapshot = {
    self: { id: 'pilot', rev: 9 },
    players: [{ name: 'Private sentinel' }],
    tactics: { afterCooldown: ['guard', 'strike'] },
    enemies: foes,
    events: [{ actor: 'other' }],
    hunts: [{ id: 'guardian', earned: false }, { id: 'past', earned: true }]
  }
  const brief = actionBrief(snapshot, 'previous')
  assert.deepEqual(brief, {
    self: snapshot.self,
    tactics: snapshot.tactics,
    nearbyPlayers: 1,
    trophies: ['past'],
    rallies: [],
    enemies: foes.slice(1)
  })
  const road = actionBrief({
    ...snapshot,
    enemies: foes.map((e) => ({ ...e, inRange: false }))
  })
  assert.deepEqual(road.enemies.map((e) => e.id), ['guardian', 'moving', 'nearest'])
})
