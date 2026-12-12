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

test('attack warnings use Cover while the normal defensive forecast stays available', () => {
  const enemy = { hp: 30, forecast: { strikeDamage: 10, markDamage: 5, moveName: 'Crush',
    incomingDamage: 9, guardedDamage: 3, attackCounterDamage: 3 } }
  assert.equal(counterWarning(enemy, 9, false).text, 'Crush · −3 HP')
})

test('Volley can make Mark the only finisher, before or after the public mark expires', () => {
  const enemy = { hp: 18, forecast: {
    strikeDamage: 16, unmarkedStrikeDamage: 12, markDamage: 18, unmarkedMarkDamage: 16,
    incomingDamage: 8, guardedDamage: 2,
  } }
  assert.equal(counterWarning(enemy, 40, false).text, 'Only marked Mark finishes · Otherwise −8 HP')
  enemy.forecast.unmarkedMarkDamage = 18
  assert.equal(counterWarning(enemy, 40, false).text, 'Mark finishes · Strike risks −8 HP')
  enemy.forecast.strikeDamage = 18
  assert.equal(counterWarning(enemy, 40, false).text, 'Mark finishes · Strike may cost −8 HP')
  enemy.forecast.unmarkedMarkDamage = 16
  assert.equal(counterWarning(enemy, 40, false).text, 'Both need Mark · If expired −8 HP')
})

test('charged Mark has its own risk both before and after public mark expiry', () => {
  const enemy = {hp:27,forecast:{strikeDamage:16,markDamage:10,markCounterDamage:9,
    incomingDamage:12,guardedDamage:3,charged:true}}
  assert.equal(counterWarning(enemy,12,false).text,'Strike lethal · Mark −9 · Guard −3')
  Object.assign(enemy.forecast,{strikeDamage:27,unmarkedStrikeDamage:23})
  assert.equal(counterWarning(enemy,12,false).text,'Strike finishes before expiry, else lethal · Mark −9 · Guard −3')
})
