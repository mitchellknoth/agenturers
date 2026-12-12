import assert from 'node:assert/strict'
import test from 'node:test'
import { drillDraft, drillSeat, sameDrillBasis } from './drill.mjs'

const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
const hero = { id, name: 'Private draft injection', role: 'warden', level: 3, hp: 42, rev: Number.MAX_SAFE_INTEGER, sigil: 'stone' }
const warden = { name: 'Ironwright', role: 'warden' }
const state = { self: hero, town: 'Cinderwatch', battle: null, party: [hero, warden] }

test('public drill eligibility reads confirmed seats and handles the wrap to captain', () => {
  assert.equal(drillSeat(state), 0)
  assert.equal(drillSeat({ ...state, party: [warden, hero] }), 1)
  for (const patch of [{ party: [hero] }, { party: [hero, { ...warden, role: 'seer' }] },
    { town: 'Dawnpost' }, { battle: { target: 'e-4' } }, { self: { ...hero, level: 2 } },
    { self: { ...hero, hp: 0 } }]) assert.equal(drillSeat({ ...state, ...patch }), null)
})
test('a rehearsal stays pinned across local refreshes and fails on a same-rev level or HP change', () => {
  const basis = { hero: id, rev: hero.rev, level: 3, hp: 42, sigil: 'stone' }
  assert.ok(sameDrillBasis(basis, state.self))
  for (const key of ['id', 'rev', 'level', 'hp', 'sigil']) assert.ok(!sameDrillBasis(basis, { ...hero, [key]: null }))
})
test('watch drafts carry public identity and human confirmation only, under 1000 characters', () => {
  for (const goal of ['protect','press']) for (const replace of [false,true]) {
    const draft = drillDraft(hero, goal, replace)
    assert.ok(draft.length <= 1000)
    assert.ok(draft.includes('expectedHero="' + id + '"'))
    assert.ok(draft.includes('rev=' + hero.rev))
    assert.match(draft, /human.*confirm.*exact lesson/i)
    assert.match(draft, /drill=basis|drill=original basis/)
    assert.equal(draft.includes('replace a learned path'), replace)
    assert.doesNotMatch(draft, /Private draft injection|enter_world|companion_turn/)
  }
  for (const self of [{ ...hero, id: id + 'x' }, { ...hero, rev: -1 }]) assert.equal(drillDraft(self,'press',true),null)
  assert.equal(drillDraft(hero,'unknown',false),null)
  assert.equal(drillDraft(hero,'press','false'),null)
})
