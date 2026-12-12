import test from 'node:test'
import assert from 'node:assert/strict'
import { townStory } from './town-stories.mjs'
import { dialogueShot } from './dialogue-stage.mjs'
import { performanceAt } from './actors/diction.mjs'
import { pilots } from './pilots.mjs'
import { towns } from './settlements.mjs'

const play = (town) => townStory({ town, self: { hp: 10 } })

test('only a living hero in a known town can see its local story', () => {
  for (const town of [null, undefined, '', 'constructor', 'elsewhere'])
    assert.equal(play(town), undefined)
  for (const { name: town } of towns) {
    const story = play(town)
    assert.equal(townStory({ town, self: { hp: 0 } }), undefined)
    assert.equal(townStory({ town, self: { hp: 30 }, battle: { turn: 1 } }), undefined)
    const same = townStory({
      town,
      self: { hp: 1, name: 'Private name' },
      party: [],
      token: 'secret',
    })
    assert.equal(story, same)
    assert.doesNotMatch(JSON.stringify(story), /Private name|secret/)
    const cast = new Set(story.lines.map((l) => l.speaker))
    assert.equal(cast.size, 2)
    for (const name of cast) assert.ok(pilots.some((p) => p.name === name))
  }
  assert.deepEqual(
    towns.map((t) => play(t.name).row),
    [0, 1, 2],
  )
})

test('every town line stays on its own speaker, including when a phone rotates', () => {
  for (const { name } of towns) {
    const { lines } = play(name)
    for (const [i, line] of lines.entries()) {
      assert.equal(line.text.split(/\s+/u).length, line.sounds.split(' ').length)
      assert.match(line.sounds, /^[aeiouAEIOUmfsldtn ]+$/u)
      assert.ok(line.duration > 1 && line.duration < 7)
      const other = lines[(i + 1) % lines.length].speaker
      const shot = dialogueShot(line, other, i % 2 ? -1 : 1)
      const visible = line.close ? [line.speaker] : [line.speaker, other]
      let opened = false
      for (let ms = 0; ms <= line.duration * 1000 + 300; ms += 25) {
        const wide = shot.frame(ms, false, 1280, 720)
        const face = wide.mark(line.speaker).acting
        for (const role of visible) {
          const mark = wide.mark(role)
          for (const value of Object.values(mark.acting)) {
            if (typeof value !== 'boolean') assert.ok(Number.isFinite(value), role)
          }
        }
        if (face.open > 0.4) opened = true
        const narrow = shot.frame(ms, false, 390, 844)
        assert.equal(narrow.mark(line.speaker).acting.open, face.open)
        if (line.response) {
          const listener = narrow.mark(other)
          assert.equal(listener.acting.open, 0)
          assert.ok(listener.acting.listen)
          assert.ok(listener.z < -1 && listener.x * narrow.mark(line.speaker).x < 0)
        } else assert.equal(narrow.mark(other), undefined)
        if (line.close) assert.equal(wide.mark(other), undefined)
        else assert.equal(wide.mark(other).acting.open, 0)
        if (ms >= line.duration * 1000) assert.equal(face.open, 0)
      }
      assert.ok(opened, line.text)
      const still = shot.frame(0, true, 568, 320)
      for (const role of visible) {
        assert.equal(still.mark(role).acting.open, 0)
        assert.equal(still.mark(role).acting.blink, 0)
      }
    }
  }
})

test('a quiet entrance keeps the lips still, and a guilty listener looks away', () => {
  const reply = play('Cinderwatch').lines.at(-1)
  for (let tick = 0; tick < 0.8; tick += 0.01) {
    assert.equal(performanceAt(reply, tick).open, 0)
    assert.equal(performanceAt(reply, tick).beat, 0)
  }
  const rounded = performanceAt(reply, reply.keys.find((k) => k.sound === 'u' && k.gain === 1).at)
  assert.ok(rounded.round > 0.9 && rounded.open > 0.4 && rounded.open < 0.5)
  assert.equal(performanceAt(reply, reply.duration).open, 0)
  const line = play("Wayfarer's Rest").lines.at(-1)
  const scene = dialogueShot(line, 'Goldveil', -1)
  const before = scene.frame(100, false, 1280, 720).mark('Goldveil').acting
  const after = scene.frame(1820, false, 1280, 720).mark('Goldveil').acting
  assert.ok(before.gaze * after.gaze < 0)
  assert.ok(after.smile > before.smile + 0.5)
})

test('each town has one close-up, keeping the speaker on the same side across the cut', () => {
  for (const { name } of towns) {
    const lines = play(name).lines
    assert.equal(lines.filter((l) => l.close).length, 1)
    assert.deepEqual(
      lines.filter((l) => l.response),
      [lines.at(-1)],
    )
    assert.ok(!lines.at(-1).close)
    const i = lines.findIndex((l) => l.close)
    const lead = lines[i],
      other = lines[i - 1]
    const side = i % 2 ? -1 : 1
    for (const [w, h] of [
      [568, 320],
      [844, 390],
      [1280, 720],
      [1920, 1080],
    ]) {
      const two = dialogueShot(other, lead.speaker, -side).frame(0, false, w, h)
      const solo = dialogueShot(lead, other.speaker, side).frame(0, false, w, h)
      const reply = dialogueShot(lines[i + 1], lead.speaker, -side).frame(0, false, w, h)
      assert.ok(solo.zoom > two.zoom * 1.2)
      for (const shot of [two, solo, reply]) assert.ok(shot.mark(lead.speaker).x * side < 0)
      assert.equal(solo.mark(other.speaker), undefined)
      assert.ok(reply.mark(lead.speaker).acting.listen)
    }
  }
})
