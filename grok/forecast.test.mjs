import { test } from 'node:test'
import assert from 'node:assert/strict'
import { counterWarning } from './forecast.mjs'

test('a lethal counter to Mark stays visible when Strike would finish', () => {
  const enemy = {
    hp: 8,
    forecast: { strikeDamage: 8, markDamage: 3, incomingDamage: 8, guardedDamage: 2 },
  }
  assert.deepEqual(counterWarning(enemy, 8, false), {
    tone: 'charged',
    text: 'Strike finishes · Mark risks −8 HP · Lethal',
  })
  assert.equal(counterWarning(enemy, 8, true).text, 'Strike finishes · Mark risks −2 HP · Guarded')
  enemy.hp = enemy.forecast.strikeDamage = 3
  assert.deepEqual(counterWarning(enemy, 8, false), {
    tone: 'finish',
    text: 'Strike or Mark finishes · No counter',
  })
})

test('a finish that depends on an active mark still shows the risk after expiry', () => {
  const enemy = {
    hp: 19,
    forecast: {
      strikeDamage: 19,
      markDamage: 10,
      incomingDamage: 8,
      guardedDamage: 6,
      unmarkedStrikeDamage: 15,
      unmarkedMarkDamage: 6,
    },
  }
  assert.deepEqual(counterWarning(enemy, 8, false), {
    tone: 'charged',
    text: 'Strike needs Mark · If expired −8 HP · Lethal',
  })
  assert.equal(
    counterWarning(enemy, 8, true).text,
    'Strike needs Mark · If expired −6 HP · Guarded',
  )
  enemy.hp = 10
  enemy.forecast.strikeDamage = 10
  enemy.forecast.unmarkedStrikeDamage = 10
  assert.equal(
    counterWarning(enemy, 8, false).text,
    'Strike finishes · Mark may cost −8 HP · Lethal',
  )
  enemy.hp = 6
  assert.equal(counterWarning(enemy, 8, false).tone, 'finish')
})
