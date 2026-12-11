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
