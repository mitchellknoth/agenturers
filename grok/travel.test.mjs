import { test } from 'node:test'
import assert from 'node:assert/strict'
import { companyStride, exchangeReady } from './travel.mjs'

test('a spectator keeps a co-traveler alongside for large updates, including the last step', () => {
  const goal = { x: 72, z: 0 }
  const hero = { x: 0, z: 0 }
  const ally = { x: 1, z: 2 }
  const flank = { x: 69, z: 3 }
  const enemy = { x: 79, z: 1 }
  let frames = 0
  while (hero.x < goal.x && frames < 250) {
    const step = companyStride(hero, goal, 1 / 40)
    hero.x += (goal.x - hero.x) * step.progress
    const follow = step.follow(ally, flank)
    assert.equal(follow, step.progress)
    ally.x += (flank.x - ally.x) * follow
    ally.z += (flank.z - ally.z) * follow
    assert.ok(Math.hypot(hero.x - ally.x, hero.z - ally.z) < 4.3)
    if (hero.x < 60) assert.ok(!exchangeReady(hero, enemy, goal, enemy))
    frames++
  }
  assert.equal(hero.x, goal.x)
  assert.deepEqual(ally, flank)
  assert.ok(exchangeReady(hero, enemy, goal, enemy))
  assert.ok(frames >= 180 && frames <= 181)
})

test('independent approaches and departures retain their own speed', () => {
  const here = { x: 5, z: -12 }
  const there = { x: 40, z: 60 }
  const stride = companyStride(here, there, 0.025)
  assert.equal(stride.follow(here, here), undefined)
  assert.equal(stride.follow(there, there), undefined)
  assert.equal(companyStride(here, here, 0.04), undefined)
  assert.ok(exchangeReady(there, here, there, here))
  assert.ok(!exchangeReady(there, here, there, there))
})
