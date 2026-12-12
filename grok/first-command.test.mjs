import assert from 'node:assert/strict'
import test from 'node:test'
import { canPrepareCommand, commandDraft } from './first-command.mjs'
import { quest, continueQuest } from './party.mjs'
import { pilots } from './pilots.mjs'
const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
const captain = { id, name: 'Marshal', role: 'warden', rev: Number.MAX_SAFE_INTEGER, hp: 1, xp: 100, level: 3, sigil: 'ember' }
const state = { self: captain, town: 'Cinderwatch', party: [captain], battle: null }
test('public First Command invitation uses public captain eligibility even when solo', () => {
  assert.ok(canPrepareCommand(state))
  for (const patch of [{party: null}, {party: [{name:'Ironwright',role:'warden'}, captain]}, {town:null},
    {battle:{target:'e-0'}}, {self:{...captain,level:2}}, {self:{...captain,xp:99}}, {self:{...captain,sigil:null}}, {self:{...captain,name:'marshal'}},
    {self:{...captain,role:'ranger'}}, {self:{...captain,hp:0}}]) assert.ok(!canPrepareCommand({...state,...patch}))
})
test('draft pins only public counters and identity, defers the exact lesson to its human', () => {
  for (const replace of [true,false]) {
    const draft = commandDraft({...captain, name:'PRIVATE', token:'SECRET'},replace)
    assert.ok(draft.length <= 1000, draft.length)
    assert.ok(draft.includes('expectedHero="' + id + '"'))
    assert.ok(draft.includes('rev=' + captain.rev))
    assert.match(draft,/First lessons require Cinderwatch/)
    assert.match(draft,/confirm the exact lesson/i)
    assert.match(draft,/inspect_world again.*original basis/)
    assert.equal(draft.includes('replace a learned lesson'), replace)
    assert.doesNotMatch(draft,/PRIVATE|SECRET|enter_world/)
  }
  assert.equal(commandDraft({...captain,rev:-1},false),null)
  assert.equal(commandDraft({...captain,id:id+'x'},false),null)
  const team = pilots.slice(1,4)
  for(const draft of [quest(pilots[0],team),continueQuest(captain,[captain,...team])])
    assert.match(draft,/never train Marshal/i)
})
