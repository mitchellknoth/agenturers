import test from 'node:test'
import assert from 'node:assert/strict'
import { storyAtRest } from './trail-stories.mjs'
import { pilots } from './pilots.mjs'
import { atBridge } from './dialogue.mjs'
import { dialogueShot } from './dialogue-stage.mjs'
import { performanceAt, scoreLine } from './actors/diction.mjs'

test('every formation gets a conversation with each seat, ending on the leader', () => {
  const leads = new Set()
  for (const [seat, p] of pilots.entries()) {
    for (let count = 1; count <= 4; count++) {
      const party = Array.from({ length: count }, (_, i) => pilots[(seat + i) % pilots.length].name)
      const lines = atBridge(party)
      assert.equal(lines[0].speaker, p.name)
      assert.equal(lines.at(-1).speaker, p.name)
      leads.add(lines[0].text)
      assert.deepEqual([...new Set(lines.map((l) => l.speaker))], party)
      for (const line of lines) {
        assert.equal(line.text.split(/\s+/).length, line.sounds.split(' ').length, line.text)
        assert.match(line.sounds, /^[aeiouAEIOUmfsldtn ]+$/u)
        assert.ok(line.duration > 1 && line.duration <= 6.5, line.text + ' ' + line.duration)
        const start = performanceAt(line, 0)
        const end = performanceAt(line, line.duration + 20)
        assert.equal(start.open, 0)
        assert.equal(end.open, 0)
        const poses = []
        for (let i = 0; i <= line.duration * 60; i++) {
          const pose = performanceAt(line, i / 60)
          for (const [key, value] of Object.entries(pose)) assert.ok(Number.isFinite(value), key)
          poses.push(pose)
        }
        assert.ok(
          poses.some((p) => p.open > 0.5),
          line.text,
        )
        assert.ok(poses.some((p) => p.nod !== start.nod))
        let lifts = 0
        for (let i = 1; i < poses.length; i++) {
          if (poses[i].beat > 0.5 && poses[i - 1].beat <= 0.5) lifts++
          assert.ok(poses[i].beat >= 0 && poses[i].beat <= 1)
        }
        assert.equal(lifts, 1, line.text)
        assert.equal(end.beat, 0)
        assert.deepEqual(performanceAt(line, 0, true), performanceAt(line, 2, true))
        assert.equal(performanceAt(line, 1, true).open, 0)
      }
    }
  }
  assert.equal(leads.size, pilots.length)
})

test('closed lips, open vowels, teeth and breath have distinct holds at the right times', () => {
  const line = scoreLine('Marshal', 'wonder', 'Mum… look back!', 'mAm lU mAs')
  const keys = line.keys
  const poseOf = (symbol) => performanceAt(line, keys.find((k) => k.sound === symbol).at)
  assert.equal(poseOf('m').open, 0)
  assert.ok(poseOf('a').open > 0.85)
  assert.ok(poseOf('u').round > 0.8)
  assert.ok(poseOf('s').teeth > 0.7)
  const pause = keys.find((k) => k.sound === ' ' && k.at > 0.3)
  assert.ok(pause)
  assert.equal(performanceAt(line, pause.at + 0.12).open, 0)
  for (const t of [0.1, 0.75, 1.25, 1.55, 2.3]) {
    const first = performanceAt(line, t)
    performanceAt(line, t + 1)
    assert.deepEqual(first, performanceAt(line, t))
  }
})

test('a smile answers its word instead of an unrelated stress in the line', () => {
  for (let offset = 0; offset < pilots.length; offset++) {
    const party = Array.from({ length: 4 }, (_, i) => pilots[(offset + i) % pilots.length])
    for (const kills of [0, 1]) {
      const play = storyAtRest({ town: null, party, self: { ...party[0], kills, hp: 84, maxHp: 90 } })
      const line = play.lines.find(l => l.to === 'grin' && l.jolt === undefined)
      assert.ok(line && line.change > 0.5)
      const sample = dt => performanceAt(line, line.change + dt)
      const first = sample(-0.16)
      assert.ok(first.blink < 0.08, line.speaker + ' looked away before ' + line.text)
      assert.ok(sample(0.24).blink > 0.96)
      assert.ok(sample(0.24).smile > first.smile)
      const finish = performanceAt(line, line.duration)
      assert.ok(finish.blink < 0.01 && finish.smile > 0.7)
      assert.equal(performanceAt(line, 0, true).blink, 0)
    }
  }
})

test('a change of thought reads eyes first and leaves the consonants in time', () => {
  const talk = (direction) => scoreLine('Marshal', 'concern', 'Wait… Back here!', 'uEt mAs iA', direction)
  const first = talk()
  const turn = talk({ to: 'alert', change: 1 })
  const t = turn.change
  const before = performanceAt(first, t), during = performanceAt(turn, t)
  assert.ok(before.brow - during.brow > 0.65)
  assert.ok(before.wide - during.wide > 0.1)
  assert.ok(Math.abs(before.smile - during.smile) < 0.06)
  assert.ok(performanceAt(turn, t + 0.5).brow < -0.6)
  assert.equal(turn.duration, first.duration)
  for (let i = 0; i < turn.duration * 60; i++) {
    const a = performanceAt(turn, i / 60), b = performanceAt(first, i / 60)
    for (const key of ['open', 'round', 'teeth', 'tongue']) assert.equal(a[key], b[key])
  }
  const pivot = scoreLine('Pathfinder', 'grin', 'Hey! Wait for me.', 'E uEt fa mi', { to: 'concern', change: 1 })
  for (let t = pivot.change + 0.45; t < pivot.duration; t += 0.02)
    assert.ok(performanceAt(pivot, t).blink < 0.05)
})

test('the puppy interrupts the line and changes the face before the last syllable', () => {
  const [bell, , pup] = atBridge(['Marshal', 'Ironwright', 'Pathfinder'])
  const glance = performanceAt(bell, bell.down[0])
  assert.ok(glance.lower > 0.8)
  assert.ok(performanceAt(bell, bell.down[0] + 0.2).nod > glance.nod)
  const surprise = performanceAt(pup, 0.34)
  const lick = performanceAt(pup, pup.jolt)
  const settled = performanceAt(pup, pup.duration)
  assert.ok(surprise.wide > 0.8 && surprise.smile < 0.2)
  assert.ok(lick.blink > 0.95 && lick.nod < surprise.nod)
  assert.ok(lick.beat > 0.7)
  assert.ok(settled.smile > 0.7 && settled.wide < 0)
  assert.equal(settled.open, 0)
  assert.equal(performanceAt(pup, pup.jolt, true).blink, 0)
})

test('changing aspect ratio and returning from a hidden tab cannot advance or rewind speech', () => {
  const [line] = atBridge(['Marshal', 'Ironwright', 'Pathfinder'])
  const scene = dialogueShot(line, 'Ironwright', 1)
  const frame = (time, still = false, w = 1280, h = 720) => scene.frame(time, still, w, h)
  const opening = frame(30)
  assert.equal(opening.mark('Pathfinder'), undefined)
  assert.equal(opening.mark('Marshal').acting.open, 0)
  const pose = frame(400)
  assert.ok(pose.mark('Marshal').acting.open > 0)
  const portrait = frame(400, false, 390, 844)
  assert.equal(portrait.mark('Ironwright'), undefined)
  assert.equal(portrait.mark('Marshal').acting.open, pose.mark('Marshal').acting.open)
  scene.pause()
  assert.deepEqual(frame(74000).mark('Marshal'), pose.mark('Marshal'))
  const reduced = frame(99000, true)
  assert.equal(reduced.mark('Marshal').acting.open, 0)
  assert.deepEqual(frame(199000, true).mark('Marshal'), reduced.mark('Marshal'))
  assert.deepEqual(frame(250000).mark('Marshal'), pose.mark('Marshal'))
  // The listener nods after the first stress and keeps closed lips.
  const next = frame(250000 + (line.accent + 0.25 - 0.37) * 1000)
  assert.notDeepEqual(next.mark('Marshal'), pose.mark('Marshal'))
  assert.ok(next.mark('Ironwright').acting.nod > 0)
  assert.equal(next.mark('Ironwright').acting.open, 0)
  assert.ok(next.mark('Ironwright').acting.listen)
})

test('dialogue uses only fixed public scripts and valid formations', () => {
  for (const bad of [
    [],
    ['constructor'],
    ['__proto__'],
    ['Marshal', 'unlisted'],
    pilots.map((p) => p.name),
  ])
    assert.deepEqual(atBridge(bad), [])
})

test('a pair blinks on separate beats and stays alive while a reader lingers', () => {
  for (const [i, line] of atBridge([
    'Marshal',
    'Ironwright',
    'Pathfinder',
    'Runekeeper',
  ]).entries()) {
    const other = line.speaker === 'Marshal' ? 'Ironwright' : 'Marshal'
    const scene = dialogueShot(line, other, i % 2 ? -1 : 1)
    const frame = (t, reduced = false) => scene.frame(1000 * t, reduced, 1280, 720)
    let nodBlink = false
    const held = [[], []]
    for (let i = 0; i < (line.duration + 18) * 60; i++) {
      const t = i / 60
      const shot = frame(t)
      const actor = shot.mark(line.speaker).acting
      const witness = shot.mark(other).acting
      assert.equal(witness.open, 0)
      assert.ok(actor.blink < 0.52 || witness.blink < 0.52, line.text + ' ' + t)
      if (t < line.duration) {
        if (witness.blink > 0.85) nodBlink = true
        continue
      }
      assert.equal(actor.open, 0)
      held[0].push(actor)
      held[1].push(witness)
    }
    assert.ok(nodBlink, line.text)
    for (const poses of held) {
      const n = poses.filter((v, i) => i && v.blink >= 0.7 && poses[i - 1].blink < 0.7).length
      assert.ok(n >= 3 && n <= 6, line.text + ' ' + n)
      const eyes = poses.map((a) => a.gaze)
      assert.ok(Math.max(...eyes) - Math.min(...eyes) > 0.009)
      assert.ok(poses.every((a) => a.beat === 0 && a.teeth === 0 && a.tongue === 0))
    }
    for (const name of [line.speaker, other]) {
      const pose = frame(60, true).mark(name).acting
      assert.equal(pose.blink, 0)
      assert.deepEqual(frame(500, true).mark(name).acting, pose)
    }
  }
})

test('the companion sees the puppy first and laughs after the interruption, even on a phone', () => {
  const line = atBridge(['Marshal', 'Ironwright', 'Pathfinder'])[2]
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [1280, 720],
  ]) {
    const scene = dialogueShot(line, 'Ironwright', 1)
    const pose = (t, still = false) => {
      const view = scene.frame(1000 * t, still, w, h)
      assert.ok(view.mark('Pathfinder').x < 0)
      const witness = view.mark('Ironwright')
      assert.ok(witness?.x > 0)
      assert.equal(witness.acting.open, 0)
      return witness.acting
    }
    pose(0)
    const notice = pose(line.jolt - 0.4)
    const startle = pose(line.jolt + 0.16)
    const grin = pose(line.jolt + 0.56)
    assert.ok(notice.lower > 0.5)
    assert.ok(startle.wide > notice.wide && startle.smile < 0.24)
    assert.ok(grin.smile > 0.8 && grin.blink > 0.9)
    const held = pose(line.duration)
    assert.ok(held.smile > 0.8 && held.blink === 0)
    const still = pose(line.jolt, true)
    assert.ok(still.smile > 0.8 && still.blink === 0)
  }
})
