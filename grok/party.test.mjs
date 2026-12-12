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
      /Never put it in chat or URLs.*battle\.slot.*battle\.target.*act_in_world brief=true.*self.rev.*24 actions/,
    )
  }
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
  const [marshal, , ranger, , seer] = pilots
  for (const draft of [quest(marshal, [ranger]), quest(marshal, [ranger, seer]), quest(seer, [])]) {
    assert.match(draft, /Keep learned skills/)
    assert.equal(draft.includes('if untrained'), draft.includes('Glasswing'))
  }
  const hero = { ...marshal, id: 'p-52a05e65-fadd-4cb1-9632-ce35f033b378' }
  assert.doesNotMatch(continueQuest(hero, [marshal, ranger]), /Glasswing/)
  assert.match(continueQuest(hero, [marshal, seer]), /Glasswing if untrained/)
})
