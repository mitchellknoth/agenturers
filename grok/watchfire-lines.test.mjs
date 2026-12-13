import assert from 'node:assert/strict'
import { test } from 'node:test'
import { battleReadings, battleScenes, storyboard, readings } from './battle-scenes.mjs'
import { dialogueShot } from './dialogue-stage.mjs'
import { performanceAt } from './actors/diction.mjs'
import { sequence } from './replay.mjs'
import { pilots } from './pilots.mjs'

const captain = { name: 'Marshal', id: 'public-fixture', role: 'warden', maxHp: 90 }
const iron = { name: 'Ironwright', role: 'warden', controlled: true }
const lantern = { id: 'e-40', name: 'Mire Lantern', kind: 'wraith', x: -53, z: 0, hp: 99, maxHp: 120, level: 3 }
function guard(turn, signal, member = iron) {
  const before = { hp: 84 - turn * 6, level: 1, xp: 0, kills: 0, rev: turn + 5, guarding: false, x: -48, z: -4 }
  return {
    before, after: { ...before, hp: before.hp - 6, rev: before.rev + 1 }, member: { ...member },
    via: member.controlled ? 'companion_turn' : 'act_in_world', action: 'guard', turn,
    response: { foe: { ...lantern }, damage: 6 }, signal, ...(signal === 'shelter' && { setup: 'cover' }),
  }
}
function play(entries, self = captain) {
  return storyboard(battleScenes(entries)[0], entries, sequence(self, entries), self)
}
test('all 26 Watchfire readings perform the same words and timing as an earned lesson', () => {
  const unique = new Set()
  for (const { name, role } of pilots) {
    for (const signal of ['shelter', 'flare']) {
      const row = guard(3, signal, { name, role, controlled: true })
      const host = name === 'Marshal' ? { ...captain, name: 'Ironwright' } : captain
      const [spoken, action] = play([row], host)
      assert.equal(spoken.lesson, 'Level 3 lesson')
      assert.equal(spoken.context, 'Linked guest · ' + (signal === 'shelter' ? 'Shelter' : 'Flare'))
      assert.equal(spoken.gain, '')
      assert.equal(spoken.partner, undefined)
      assert.equal(action.events[0].signal, signal)
      assert.equal(action.end.self.hp, 60)
      const { reading, ...score } = battleReadings(name)[readings.indexOf(signal)]
      assert.equal(reading.toLowerCase(), signal)
      assert.deepEqual(spoken.line, score)
      assert.equal(score.sounds.split(' ').length, score.text.split(' ').length, score.text)
      assert.match(score.sounds, /^[aeiouAEIOUmfsldtn ]+$/u)
      assert.ok(score.duration > 1.25 && score.duration < 4.25, score.text + ' ' + score.duration)
      const poses = score.keys.map(k => performanceAt(score, k.at))
      for (const pose of poses) assert.ok(Object.values(pose).every(Number.isFinite), score.text)
      assert.ok(poses.some(p => p.open > 0.38), score.text)
      assert.ok(poses.some(p => Math.abs(p.brow - poses[0].brow) > 0.25), score.text)
      assert.equal(poses.at(-1).open, 0)
      const held = performanceAt(score, score.accent, true)
      assert.equal(held.open, 0)
      assert.equal(held.blink, 0)
      assert.deepEqual(held, performanceAt(score, score.duration * 3, true))
      if (signal === 'flare') {
        const shot = dialogueShot(score, undefined, 1, true)
        shot.frame(0, false, 390, 844)
        const spot = shot.frame(160, false, 390, 844).mark(name).acting
        const turn = shot.frame(370, false, 390, 844).mark(name).acting
        assert.ok(spot.glint > 0.97 && spot.wide <= 0.92 && spot.gaze < 0.04)
        assert.ok(turn.turn > spot.turn + 0.15, 'the eyes lead the head')
      }
      unique.add(score.text)
    }
  }
  assert.equal(unique.size, 26)
})
test('a personal lesson replaces an ordinary Guard even after two calls, with a silent recorded captain', () => {
  const rows = [guard(1, undefined, captain), guard(2), guard(3, 'shelter')]
  const reel = play(rows)
  const lesson = reel.filter(s => s.lesson)
  assert.equal(lesson.length, 1)
  const pose = lesson[0]
  assert.equal(pose.partner, 'Marshal')
  assert.equal(pose.line.text, 'Come closer. I built it for two.')
  assert.equal(pose.start.self.hp, 66)
  assert.equal(pose.start.self.guarding, false)
  assert.match(pose.summary, /Ironwright · Linked guest · Shelter · Level 3 lesson/)
  assert.doesNotMatch(pose.summary, /XP|Cover ready/)
  assert.deepEqual(reel.filter(s => !s.line).map(s => s.index), [0, 1, 2])
  assert.match(reel.at(-1).summary, /Shelter · Cover ready · −6 HP/)
  assert.equal(reel.filter(s => s.line && s.index === 2).length, 1)
  for (const [w, h] of [[1280, 720], [390, 844], [568, 280]]) {
    const shot = dialogueShot(pose.line, pose.partner, 1)
    const first = shot.frame(0, false, w, h)
    const late = shot.frame(1000 * (pose.line.duration - 0.5), false, w, h)
    assert.ok(late.mark('Ironwright').acting.smile > 0.35)
    const face = late.mark('Marshal').acting
    assert.ok(face.smile > first.mark('Marshal').acting.smile + 0.35)
    assert.equal(face.open, 0)
    assert.equal(face.teeth, 0)
  }
  assert.equal(play([rows.at(-1)])[0].partner, undefined)
  assert.equal(play(rows, { ...captain, name: 'Thorn', role: 'ranger' }).at(-2).partner, undefined)
})
test('the historical signal selects the lesson independently of today’s assignments and current build', () => {
  for (const via of ['act_in_world', '/world/act']) {
    const row = guard(3, 'flare', captain)
    for (const state of [row.before, row.after]) Object.assign(state, { xp: 100, level: 3 })
    row.via = via
    const [spoken] = play([row])
    assert.equal(spoken.context, 'Captain · Flare')
    assert.equal(spoken.lesson, 'Level 3 lesson')
    assert.doesNotMatch(spoken.summary, /Cover|XP|damage|ready/)
  }
  const guest = guard(3, 'flare')
  const changed = { ...captain, level: 8, party: [], watchfire: { kind: 'shelter', secret: 'PRIVATE' } }
  const original = play([guest])[0]
  assert.equal(original.line.text, 'There! Follow the sparks.')
  assert.deepEqual(play([guest], changed)[0].line, original.line)
  assert.doesNotMatch(JSON.stringify(original), /PRIVATE|Shelter|damage|XP/)
})
test('ordinary training, captain cover and ambiguous records cannot impersonate a learned performance', () => {
  for (const alter of [
    e => delete e.signal,
    e => delete e.via,
    e => delete e.member.controlled,
    e => delete e.setup,
    e => { e.via = 'act_in_world' },
    e => { e.via = '/world/act' },
    e => { e.signal = 'constructor' },
    e => { e.signal = 'PRIVATE' },
    e => { e.member.name = 'Marshal' },
    e => { e.member.controlled = false; e.via = 'act_in_world' },
    e => { e.action = 'rest'; e.heal = 0 },
    e => { e.response.foe.id = 'e-0' },
    e => { e.response.foe.kind = 'king' },
    e => { e.before.guarding = true },
    e => { e.after.hp = 0 },
    e => { e.response.damage = 8 },
    e => { e.response.damage = 0; e.after.hp = e.before.hp },
  ]) {
    const row = guard(3, 'shelter')
    alter(row)
    const [spoken] = play([row])
    assert.ok(!spoken.lesson, String(alter))
    assert.doesNotMatch(spoken.summary, /Level 3|PRIVATE|Shelter|Flare/)
  }
})
