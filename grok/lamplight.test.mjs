import test from 'node:test'
import assert from 'node:assert/strict'
import { pilots } from './pilots.mjs'
import { dialogueShot } from './dialogue-stage.mjs'
import { performanceAt, scoreLine } from './actors/diction.mjs'
import { lampPlay, lampDraft, lampBasis, stillAtLamps } from './lamplight.mjs'
const first = '5f5e0312-8fa6-4933-a226-5b4527921860'
const second = 'ff97623a-fe0b-41ce-9011-2d708f0e3b73'
function visit(state = 'waiting', members = 2, lead = 0) {
  const party = Array.from({ length: members }, (_, i) => ({ ...pilots[(lead + i) % pilots.length] }))
  const generation = state === 'empty' ? 'initial' : first
  const offer = { choice: state === 'waiting' ? 'answer' : 'leave', generation }
  return {
    self: { ...party[0], hp: 90, rev: 35, id: 'p-' + second, label: 'PRIVATE' },
    party,
    town: 'Cinderwatch',
    battle: null,
    keepLight: { state, generation },
    hunts: [{ id: 'e-39', earned: true }],
    actions: ['keep_light'],
    tactics: { legalActions: ['keep_light'], keepLight: { result: null, offer }, note: 'PRIVATE' },
  }
}

test('lamplight plays use only the current two pilots or a solo reading at the exact stand', () => {
  for (const state of ['empty', 'waiting', 'paired'])
    for (const count of [1, 2, 4])
      for (const i of pilots.keys()) {
        const snapshot = visit(state, count, i)
        const play = lampPlay(snapshot)
        assert.ok(stillAtLamps(snapshot, play))
        assert.equal(play.lines.length, count === 1 ? 2 : 4)
        assert.equal(play.row, 0)
        for (const [j, line] of play.lines.entries()) {
          assert.equal(line.speaker, snapshot.party[j % Math.min(count, 2)].name)
          assert.doesNotMatch(JSON.stringify(line), /PRIVATE/)
          assert.equal(line.text.split(' ').length, line.sounds.split(' ').length)
          assert.match(line.sounds, /^[mfslndtaeiou ]+$/i)
          assert.ok(
            line.accent > 0 &&
              line.keys.every((key) => Object.values(performanceAt(line, key.at)).every(Number.isFinite)),
          )
          assert.equal(performanceAt(line, line.duration).open, 0)
        }
        snapshot.keepLight.generation = second
        assert.equal(stillAtLamps(snapshot, play), false)
      }
})

test('a watcher has no personal receipt and can only draft a bounded, explicit decision', () => {
  for (const state of ['empty', 'waiting', 'paired']) {
    const s = visit(state)
    s.self.rev = Number.MAX_SAFE_INTEGER
    const own = lampBasis(s, false)
    assert.deepEqual(own.offer, s.tactics.keepLight.offer)
    const draft = lampDraft(s)
    assert.ok(draft.length <= 1000)
    assert.ok(draft.includes(s.self.id) && draft.includes(JSON.stringify(own.offer)))
    assert.match(draft, /ask me to confirm.*ALL chats.*Wait for my reply.*Inspect again/)
    assert.doesNotMatch(draft, /PRIVATE|controller|https?:/)
    const anonymous = lampBasis(s, true)
    for (const result of ['waiting', 'received', 'answered']) {
      s.tactics.keepLight.result = result
      assert.equal(lampBasis(s, false).offer, null)
      assert.equal(lampBasis(s, false).result, result)
      assert.deepEqual(lampBasis(s, true), anonymous)
      assert.equal(lampDraft(s), draft)
      assert.deepEqual(lampPlay(s), lampPlay(visit(state)))
    }
  }
})

test('no light can be inferred from a name, a stale offer, incomplete observation or wrong trophy', () => {
  for (const mutate of [
    (s) => (s.hunts[0].earned = false),
    (s) => (s.hunts[0].id = 'e-40'),
    (s) => (s.actions = []),
    (s) => (s.tactics.legalActions = []),
    (s) => delete s.tactics.keepLight,
    (s) => (s.tactics.keepLight.offer = null),
    (s) => (s.tactics.keepLight.offer.generation = second),
    (s) => (s.tactics.keepLight.offer.choice = 'leave'),
    (s) => (s.tactics.keepLight.result = 'OTHER'),
    (s) => (s.self.id = 'Marshal'),
    (s) => (s.self.rev = -1),
  ]) {
    const s = visit()
    mutate(s)
    assert.ok(!lampBasis(s, false)?.offer)
  }
  for (const mutate of [
    (s) => (s.party[1] = s.party[0]),
    (s) => (s.party = []),
    (s) => (s.town = 'Dawnpost'),
    (s) => (s.battle = {}),
    (s) => (s.self.hp = 0),
    (s) => delete s.keepLight,
    (s) => (s.keepLight.state = 'toString'),
    (s) => (s.keepLight.generation = 'initial'),
    (s) => (s.keepLight.generation = 'PRIVATE'),
    (s) => (s.keepLight.state = 'empty'),
  ]) {
    const s = visit(),
      play = lampPlay(s)
    mutate(s)
    assert.equal(stillAtLamps(s, play), false)
    assert.equal(lampPlay(s), undefined)
    assert.equal(lampDraft(s), undefined)
  }
})

test('both faces remain posed during the answering glance, including the still frame', () => {
  for (const state of ['empty', 'waiting', 'paired']) {
    const s = visit(state)
    const [listener] = s.party
    const last = lampPlay(s).lines.at(-1)
    for (const [width, height] of [
      [1280, 720],
      [320, 568],
    ])
      for (const still of [true, false]) {
        const shot = dialogueShot(last, listener.name, -1)
        for (let ms = 0; ms < (last.duration + 2) * 1000; ms += 33) {
          const frame = shot.frame(ms, still, width, height)
          for (const seat of s.party) {
            const actor = frame.mark(seat.name)
            assert.ok(actor)
            for (const [key, value] of Object.entries(actor.acting))
              if (typeof value === 'number')
                assert.ok(Number.isFinite(value), state + ' ' + seat.name + ' ' + key)
          }
        }
      }
  }
})

test('a shared reaction has a safe timing cue if a rewrite loses its marked word', () => {
  for (const [response, key] of [
    ['glow', 'change'],
    ['delight', 'jolt'],
  ]) {
    for (const index of [undefined, 4]) {
      const line = scoreLine('Marshal', 'wonder', 'Oh!', 'O', { response, [key]: index })
      assert.ok(line.accent > 0)
      assert.equal(line[key], line.accent)
    }
  }
})

test('only roster companions speak for a party led by a custom captain', () => {
  for (let count = 1; count <= 4; count++) {
    const s = visit('empty', count)
    s.self.name = s.party[0].name = 'Private captain'
    assert.ok(lampBasis(s, false).offer)
    assert.ok(lampDraft(s))
    assert.doesNotMatch(lampDraft(s), /Private captain/)
    const play = lampPlay(s)
    if (count === 1) {
      assert.equal(play, undefined)
      continue
    }
    assert.ok(stillAtLamps(s, play))
    assert.doesNotMatch(JSON.stringify(play), /Private captain/)
    assert.deepEqual(
      [...new Set(play.lines.map((x) => x.speaker))],
      s.party.slice(1, 3).map((x) => x.name),
    )
    assert.equal(play.lines.length, count === 2 ? 2 : 4)
    s.party.pop()
    assert.equal(stillAtLamps(s, play), false)
  }
})
