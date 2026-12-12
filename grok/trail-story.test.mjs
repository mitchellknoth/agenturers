import test from 'node:test'
import assert from 'node:assert/strict'
import { pairAt } from './fireflies.mjs'
import { pilots } from './pilots.mjs'
import { dialogueShot } from './dialogue-stage.mjs'
import { storyAtRest, stillAtStory } from './trail-stories.mjs'

const state = (n = 4, patch = {}) => ({
  self: { ...pilots[0], id: 'p-one', rev: 4, hp: 90, maxHp: 90, kills: 0, ...patch },
  party: pilots.slice(0, n),
  town: null,
  battle: null,
})

test('trail talk uses the party on foot, with low health taking precedence over a win', () => {
  const fresh = state()
  const win = state(4, { kills: 1 })
  const hurt = state(4, { hp: 30, kills: 1 })
  const first = storyAtRest(fresh)
  assert.equal(first.title, 'Blink Twice')
  assert.equal(storyAtRest(win).title, 'The Far Bank')
  assert.equal(storyAtRest(hurt).title, 'One Minute')
  // The exhausted captain gets the last look, even with four speakers.
  assert.equal(storyAtRest(hurt).lines.at(-1).trailListener, hurt.self.name)
  assert.equal(first.lines.at(-1).trailListener, fresh.party[2].name)
  assert.equal(storyAtRest(state(4, { hp: 31, kills: 1 })).title, 'The Far Bank')
  // Shared XP can land at the same revision. Re-check what was offered.
  assert.equal(stillAtStory(structuredClone(fresh), first), true)
  assert.equal(stillAtStory(win, first), false)
  assert.equal(stillAtStory(hurt, storyAtRest(win)), false)
  assert.equal(stillAtStory(state(3), first), false)
  assert.equal(
    stillAtStory({ ...fresh, party: [pilots[0], pilots[2], pilots[1], pilots[3]] }, first),
    false,
  )
  const home = { ...fresh, town: 'Cinderwatch' }
  assert.equal(stillAtStory(home, first), false)
  assert.equal(stillAtStory(fresh, storyAtRest(home)), false)
  assert.equal(storyAtRest(home).title, 'On Three')
})

test('no encounter, defeat, arbitrary name or unverified seat can become a trail scene', () => {
  const s = state()
  const stale = storyAtRest(s)
  const forged = { name: 'My private label', role: 'warden' }
  for (const bad of [
    null,
    {},
    { ...s, battle: { target: 'e-1' } },
    { ...s, town: undefined },
    state(1, { hp: 0 }),
    state(1, { maxHp: 0 }),
    state(1, { kills: undefined }),
    state(1, { name: 'Runekeeper' }),
    { ...s, party: [] },
    { ...s, party: [pilots[0], pilots[0]] },
    { ...s, party: pilots.slice(0, 5) },
    { ...s, party: [pilots[0], forged] },
    { ...s, party: [pilots[0], null] },
    { ...s, party: [pilots[0], { ...pilots[1], role: 'seer' }] },
    { ...s, self: { ...s.self, ...forged }, party: [forged] },
  ]) {
    assert.equal(storyAtRest(bad), undefined)
    assert.equal(stillAtStory(bad, stale), false)
  }
  const changed = {
    ...s,
    token: 'secret',
    party: s.party.map((p) => ({ ...p, controlled: true, label: 'private' })),
  }
  assert.deepEqual(storyAtRest(changed), stale)
  assert.doesNotMatch(JSON.stringify(stale), /p-one|secret|controlled|private|tactics|style/)
})

test('one to four pilots speak in formation, with silent listeners and a still performance', () => {
  for (const who of pilots.keys())
    for (let size = 1; size <= 4; size++)
      for (const patch of [{}, { kills: 1 }, { hp: 1 }]) {
        const party = [...pilots, ...pilots].slice(who, who + size)
        const s = state(size, { ...patch, ...party[0] })
        const { lines } = storyAtRest({ ...s, party })
        assert.deepEqual(
          [...new Set(lines.map((l) => l.speaker))],
          party.map((p) => p.name),
        )
        assert.equal(lines.length, size === 1 ? 2 : 4)
        for (const [i, line] of lines.entries()) {
          assert.equal(line.text.split(' ').length, line.sounds.split(' ').length, line.text)
          assert.match(line.sounds, /^[aeiouAEIOUmfsldtn ]+$/u)
          const partner = line.trailListener ?? lines[i - 1]?.speaker ?? lines[1].speaker
          const shot = dialogueShot(
            line,
            partner === line.speaker ? undefined : partner,
            i % 2 ? -1 : 1,
          )
          let widest = 0
          for (let ms = 0; ms < line.duration * 1000 + 490; ms += 67) {
            const f = shot.frame(ms, false, 390, 844)
            const body = f.mark(line.speaker).acting
            widest = Math.max(widest, body.open)
            const other = f.mark(partner)
            if (other?.acting.listen) {
              assert.equal(other.acting.open, 0)
              assert.ok(!(body.blink > 0.6 && other.acting.blink > 0.6), line.text)
            }
            if (ms >= line.duration * 1000) assert.equal(body.open, 0)
          }
          assert.ok(widest > 0.38, line.text)
          const still = shot.frame(0, true, 1280, 720)
          assert.equal(still.mark(line.speaker).acting.blink, 0)
          assert.equal(still.mark(line.speaker).acting.open, 0)
        }
      }
})

test('the far light leads the listener’s smile and remains in time across holds', () => {
  const scene = storyAtRest(state())
  const line = scene.lines.at(-1)
  const other = scene.lines.at(-2).speaker
  const shot = dialogueShot(line, other, -1)
  const sample = (t) => shot.frame(t * 1000, false, 1280, 720)
  sample(0)
  assert.ok(pairAt(0.3, line.change)[0] > 0.9)
  assert.ok(pairAt(0.55, line.change)[0] < 0.1)
  assert.ok(pairAt(0.8, line.change)[0] > 0.9)
  const before = sample(line.change - 0.35)
  const light = sample(line.change)
  const smile = sample(line.change + 0.55)
  assert.equal(light.replyAt, line.change)
  assert.ok(pairAt(light.seconds, light.replyAt)[1] > 0.99)
  assert.ok(before.mark(other).acting.lower > light.mark(other).acting.lower)
  assert.ok(light.mark(other).acting.smile < 0.22)
  assert.ok(smile.mark(other).acting.smile > 0.8)
  assert.equal(smile.mark(other).acting.open, 0)
  const still = shot.frame(7000, true, 320, 568)
  assert.equal(still.seconds, shot.frame(8900, true, 320, 568).seconds)
})
