import assert from 'node:assert/strict'
import test from 'node:test'
import { betweenTurns, byline, decisionBy } from './decisions.mjs'

const guest = {
  via: 'companion_turn', member: { name: 'Glasswing', controlled: true },
  action: 'guard', turn: 2, response: { foe: { id: 'e-0' }, damage: 1 },
}

test('distinguishes orders from linked portraits and the party member executing a move', () => {
  assert.equal(byline(guest), 'Linked guest · MCP')
  assert.equal(byline({ ...guest, via: 'act_in_world' }), 'Captain cover · MCP')
  assert.equal(byline({ ...guest, via: '/world/act' }), 'Captain cover · Direct')
  assert.equal(byline({ ...guest, member: { name: 'Glasswing' }, via: 'act_in_world' }), 'Captain · MCP')
  assert.equal(byline({ action: 'move', via: '/world/act' }), 'Captain · Direct')
  assert.equal(decisionBy({ ...guest, action: 'mark', foe: guest.response.foe, response: undefined }), 'linked')
  for (const missing of [
    { via: undefined }, { via: 'unknown' }, { turn: 0 }, { action: 'assign' },
    { action: 'mark' }, { response: undefined }, { member: { name: 'Glasswing' } },
    { action: 'train', via: 'act_in_world' },
  ]) assert.equal(byline({ ...guest, ...missing }), '')
})

test('the journal separates off-turn XP from a finish and handles gaps without attribution', () => {
  const after = { rev: 4, xp: 25, level: 1 }
  assert.equal(betweenTurns(after, after), '')
  assert.equal(betweenTurns(after, { rev: 4, xp: 50, level: 2 }), 'Between turns · Captain +25 XP · Level 2')
  assert.equal(betweenTurns(after, { rev: 4, xp: 125, level: 3 }), 'Between turns · Captain +100 XP · Level 3')
  assert.equal(betweenTurns(after, { rev: 6, xp: 50, level: 2 }), 'Break in the record')
  assert.equal(betweenTurns(after, { rev: 7, xp: 25, level: 1 }), 'Break in the record')
})
