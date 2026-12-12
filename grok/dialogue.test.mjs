import test from 'node:test'
import assert from 'node:assert/strict'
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
