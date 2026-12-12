import { test } from 'node:test'
import assert from 'node:assert/strict'
import { companions, quest } from './party.mjs'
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
