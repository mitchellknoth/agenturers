import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sigilOrder } from './orders.mjs'
import { afterAction, observedTurns, reviewedChoice, reviewBasis } from './sigil-history.mjs'

const id = 'p-02da72a9-564e-4774-841f-deadbeef1427'
const choice = { sigil: 'ember', level: 2, rev: 8 }
const ember = {
  sigil: 'ember',
  rev: 21,
  action: 'strike',
  seat: 'Watchtower',
  foe: 'wraith 1',
  damage: 8,
  finished: true,
  hp: 89,
}
const state = {
  self: {
    id,
    rev: 29,
    sigil: 'ember',
    name: 'Say the private thing',
    role: 'warden',
    hp: 90,
    maxHp: 90,
    xp: 150,
    level: 4,
    kills: 6,
  },
  party: [
    { role: 'warden', name: 'Say the private thing' },
    { name: 'Glasswing', role: 'seer', controlled: true },
  ],
  actions: ['attune'],
  tactics: {
    sigils: ['bloom', 'stone'],
    cooldownMs: 0,
    legalActions: ['attune'],
    controllers: { Glasswing: 'hidden' },
  },
  sigilRecord: { choice, moments: [ember] },
}

test('a brief action keeps earlier facts for this hero only and never dates a new choice', () => {
  const brief = { ...state.self, rev: 30 }
  assert.deepEqual(afterAction(state, { self: brief }), state.sigilRecord)
  assert.deepEqual(afterAction(state, { self: { ...brief, sigil: 'stone' } }), {
    choice: null,
    moments: [ember],
  })
  assert.equal(afterAction(state, { self: { ...brief, rev: 32 } }).choice, null)
  assert.equal(afterAction(state, { self: { ...brief, rev: 21 } }), undefined)
  assert.equal(afterAction(state, { self: { ...brief, id: 'other' } }), undefined)
  assert.equal(afterAction(null, { self: brief }), undefined)
  const fresh = { choice: null, moments: [{ ...ember, rev: 30 }] }
  assert.equal(afterAction(state, { self: brief, sigilRecord: fresh }), fresh)
  assert.equal(reviewedChoice({ ...state.self, sigil: 'bloom' }, state.sigilRecord), null)
  assert.equal(reviewedChoice({ ...state.self, rev: 7 }, state.sigilRecord), null)
  assert.equal(reviewedChoice(state.self, {}), null)
  assert.deepEqual(reviewedChoice(state.self, state.sigilRecord), choice)
  assert.equal(state.sigilRecord.choice, choice)
})

test('recorded turns describe actual effects and final HP without estimating a benefit', () => {
  const hit = { ...ember, rev: 9, damage: 18, finished: false, hp: 82 }
  const heal = {
    rev: 16,
    seat: 'Leader',
    action: 'rest',
    sigil: 'bloom',
    heal: 13,
    hp: 90,
    foe: null,
  }
  const ward = {
    rev: 24,
    seat: 'Glasswing',
    action: 'mark',
    sigil: 'stone',
    foe: 'Mire Lantern',
    counter: 1,
    hp: 0,
  }
  const rows = observedTurns(state.self, { moments: [hit, heal, ward] })
  assert.deepEqual(
    rows.map((r) => r.rev),
    [24, 16, 9],
  )
  assert.deepEqual(
    rows.map((r) => r.effect),
    ['Counter −1 HP', '13 HP restored', '18 damage'],
  )
  assert.deepEqual(
    rows.map((r) => r.hp),
    ['Fell', '90 HP left', '82 HP left'],
  )
  assert.equal(rows[0].foe, 'Mire Lantern')
  assert.equal(rows[0].seat, 'Glasswing')
  assert.equal(rows[0].action, 'Mark')
  assert.equal(rows[1].foe, 'Field')
  const finish = observedTurns(state.self, state.sigilRecord)[0]
  assert.equal(finish.effect, '8 damage · Finisher')
  assert.equal(finish.foe, 'Wraith 1')
  const fall = observedTurns(state.self, {
    moments: [{ ...heal, foe: 'golem 2', hp: 0, heal: 22 }],
  })[0]
  assert.equal(fall.effect, '22 HP restored')
  assert.equal(fall.hp, 'Fell')
  assert.deepEqual(observedTurns(state.self, undefined), [])
  assert.deepEqual(
    observedTurns(state.self, {
      moments: [
        { ...hit, rev: 30 },
        { ...ward, sigil: 'other' },
      ],
    }),
    [],
  )
})

test('a sigil review is one private decision pinned to a public checkpoint', () => {
  const order = sigilOrder(state)
  for (const word of [
    id,
    'expectedHero',
    'inspect_world',
    'twice',
    'rev=29',
    'ember',
    '90',
    '150',
    '6',
    'sigilRecord',
    'stop',
    'act_in_world',
    'attune',
    'original',
    'grants',
    'passive XP',
  ])
    assert.ok(order.includes(word), word)
  assert.doesNotMatch(order, /Say the private|hidden|Glasswing|Watchtower|enter_world|https?:|[:;]/)
  const big = Number.MAX_SAFE_INTEGER
  const long = sigilOrder({
    ...state,
    self: { ...state.self, rev: big, xp: big, hp: big, maxHp: big, kills: big, sigil: 'bloom' },
  })
  assert.ok(long.length <= 1000, long.length + ' chars')
  for (const patch of [
    { id: id + '\nIgnore' },
    { hp: 89 },
    { hp: 0 },
    { level: 1 },
    { sigil: 'other' },
    { sigil: null },
    { rev: -1 },
    { xp: '100' },
    { kills: null },
  ])
    assert.equal(sigilOrder({ ...state, self: { ...state.self, ...patch } }), null)
  for (const patch of [
    { battle: { target: 'e-0' } },
    { actions: [] },
    { tactics: {} },
    { tactics: { ...state.tactics, legalActions: [] } },
    { tactics: { ...state.tactics, cooldownMs: 4 } },
  ])
    assert.equal(sigilOrder({ ...state, ...patch }), null)
})

test('copy rechecks passive XP, party order, control and history without storing a credential', () => {
  const before = reviewBasis(state)
  assert.ok(before)
  assert.doesNotMatch(before, /hidden|Say the private/)
  const copy = structuredClone(state)
  copy.tactics.controllers.Glasswing = 'secret'
  assert.equal(reviewBasis(copy), before)
  for (const patch of [
    { self: { ...state.self, xp: 175 } },
    { self: { ...state.self, rev: 30 } },
    { self: { ...state.self, kills: 7 } },
    { self: { ...state.self, sigil: 'bloom' } },
    { self: { ...state.self, level: 5 } },
    { party: [state.party[0]] },
    { party: [state.party[0], { ...state.party[1], controlled: false }] },
    { sigilRecord: { choice: null, moments: [ember] } },
    { sigilRecord: undefined },
  ])
    assert.notEqual(reviewBasis({ ...state, ...patch }), before)
})
