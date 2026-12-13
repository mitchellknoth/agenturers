import { test } from 'node:test'
import assert from 'node:assert/strict'
import { companions, quest, continueQuest } from './party.mjs'
import { pilots } from './pilots.mjs'

test('lineups retain turn order, reject duplicate and missing companions and permit solo play', () => {
  const leader = pilots[0]
  const choices = (saved) => companions(pilots, leader, saved).map((p) => p.name)
  assert.deepEqual(choices(null), ['Ironwright', 'Pathfinder', 'Runekeeper'])
  assert.deepEqual(choices('invalid'), choices(null))
  assert.deepEqual(choices('[]'), [])
  assert.deepEqual(choices('["Marshal","Unknown","Thorn","Thorn","Aegis","Herald","Goldveil"]'), [
    'Thorn',
    'Aegis',
    'Herald',
  ])
  assert.deepEqual(companions(pilots.slice(0, 1), leader, '["Thorn"]'), [])
})

test('party quests only use the public pilot catalog and remain within the prompt budget', () => {
  const longest = pilots.toSorted((a, b) => b.name.length - a.name.length)
  for (const leader of pilots) {
    const group = longest.filter((p) => p !== leader).slice(0, 3)
    const prompt = quest({ ...leader, label: 'secret', style: 'private' }, [
      ...group,
      { name: 'Secret' },
    ])
    assert.ok(prompt.length <= 1000, leader.name)
    assert.doesNotMatch(prompt, /secret|private style/i)
    assert.ok(prompt.includes(leader.style))
    assert.ok(prompt.includes('party=' + JSON.stringify(group.map((p) => p.name))))
    assert.match(
      prompt,
      /No token in chat\/URLs.*battle\.slot.*battle\.target.*act_in_world brief=true.*self.rev.*24 actions/,
    )
  }
})

test('each launch distinguishes creation from recovery before giving the first action', () => {
  for (const pilot of pilots) {
    const prompt = quest(pilot, [])
    assert.ok(prompt.includes(`Never entered? enter_world once name="${pilot.name}" role="${pilot.role}" party=[]`))
    assert.equal(prompt.match(/enter_world/g).length, 1)
    assert.doesNotMatch(prompt, /[:;]/)
    assert.match(prompt, /Save token \+ public self\.id.*Resume both or stop/)
    assert.match(prompt, /Pin expectedHero=saved ID with token.*inspect_world.*Check ID\/name\/role.*mismatch\? Stop.*act_in_world/)
    assert.match(prompt, /Keep party.*Stop before any controlled seat.*2 new wins with sigil or 24 actions/)
  }
})

test('every ordered launch and continuation fits the 1000-character prompt limit', () => {
  const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
  function check(leader, team) {
    const party = [leader, ...team]
    for (const draft of [quest(leader, team), continueQuest({ ...leader, id }, party)]) {
      assert.ok(draft.length <= 1000, leader.name + ' ' + draft.length)
      assert.equal(draft.includes('delivery='), team.length === 0)
    }
    if (team.length < 3)
      for (const next of pilots) if (!party.includes(next)) check(leader, [...team, next])
  }
  for (const pilot of pilots) check(pilot, [])
})

test('a follow-up quest pins the save and never interpolates player-controlled text', () => {
  const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
  const hero = { id, name: 'Private', role: 'warden', token: 'LEAK', level: 3 }
  const prompt = continueQuest(hero)
  assert.ok(prompt.includes(`expectedHero="${id}"`))
  assert.match(prompt, /inspect_world.*self.id.*stop/i)
  assert.match(prompt, /battle.setup.*24 actions/)
  assert.doesNotMatch(prompt, /Private|LEAK|enter_world/i)
  assert.ok(prompt.length <= 1000)
  assert.equal(continueQuest({ id: id + ' malicious' }), null)
  assert.equal(continueQuest({ id: 'p-' + '-'.repeat(36) }), null)
  for (const p of pilots) {
    const follow = continueQuest({ ...p, id }, [p, pilots[4]])
    assert.ok(follow.includes(p.style))
    assert.ok(follow.length <= 1000, p.name)
  }
})

test('a quest respects the actual lineup and protects existing training', () => {
  const [marshal, warden, ranger, other, seer] = pilots
  const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
  for (const member of [warden, ranger, seer, other]) {
    for (const draft of [quest(marshal, [member]), continueQuest({ ...marshal, id }, [member])]) {
      assert.match(draft, /Keep skills/)
      assert.equal(draft.includes('null tactics.training'), member !== other)
    }
  }
})

test('launch and resume ask for current seat ownership even when a copied lineup is stale', () => {
  const [leader, first, second] = pilots
  const captain = { ...leader, id: 'p-52a05e65-fadd-4cb1-9632-ce35f033b378' }
  const draft = quest(leader, [first, second])
  for (const flags of [[false, false], [true, false], [true, true]]) {
    const members = [first, second].map((pilot, i) => ({ ...pilot, controlled: flags[i] }))
    const resume = continueQuest(captain, [leader, ...members])
    assert.equal(resume, continueQuest(captain, [leader, first, second]))
    for (const text of [draft, resume]) {
      assert.match(text, /inspect_world.*Name live party\[\]\.controlled seats.*Play unlinked.*One captain reward\/qualifying kill.*Guest XP needs own assist.*Stop before any controlled seat/)
      assert.doesNotMatch(text, /companion_turn|await_party_turn|action=assign/)
    }
  }
})

test('solo, fully linked and mixed resumes leave the optional opener to the live party', () => {
  const [leader, first, second] = pilots
  const captain = { ...leader, id: 'p-52a05e65-fadd-4cb1-9632-ce35f033b378' }
  const linked = { ...first, controlled: true }
  for (const party of [[leader], [leader, linked], [leader, linked, second]]) {
    const prompt = continueQuest(captain, party)
    assert.match(prompt, /Omit opener unless L4\+ and choosing a live unlinked companion on engage/)
    assert.match(prompt, /Stop before any controlled seat/)
    for (const m of party.slice(1)) assert.ok(!prompt.includes(m.name))
  }
})

test('solo captains may style only their own Strike and share the scripted link when present', () => {
  const id = 'p-52a05e65-fadd-4cb1-9632-ce35f033b378'
  for (const pilot of pilots) {
    const self = { ...pilot, id, label: 'PRIVATE', token: 'SECRET' }
    for (const text of [quest(self, []), continueQuest(self, [self])]) {
      assert.match(text, /expectedHero=.*inspect_world.*Stop before any controlled seat/)
      assert.match(text, /Only battle\.slot=0 Strike may use public delivery=measured or bold\./)
      assert.match(text, /24 actions\. view_world\. Share scripted scene URL if offered\./)
      assert.match(text, /No token in chat\/URLs.*No purchases/)
      assert.doesNotMatch(text, /PRIVATE|SECRET|companion_turn/)
      assert.ok(text.length <= 1000, pilot.name + ' ' + text.length)
    }
    const other = pilots.find(p => p !== pilot)
    for (const party of [[], [other], [self, other], [self, { ...other, controlled: true }]]) {
      assert.doesNotMatch(continueQuest(self, party), /delivery=|scene URL/)
    }
    const custom = { ...self, name: 'Custom' }
    assert.doesNotMatch(continueQuest(custom, [custom]), /delivery=|scene URL/)
  }
})
