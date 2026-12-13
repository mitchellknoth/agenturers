import assert from 'node:assert/strict'
import { test } from 'node:test'
import { battleScenes, sceneFragment, sceneRange, findScene } from './battle-index.mjs'
import { storyboard, battleReadings, readings } from './battle-scenes.mjs'
import { performanceAt } from './actors/diction.mjs'
import { sequence } from './replay.mjs'
import { Vector3 } from 'three'
import { createActor } from './actors.mjs'
import { pilots } from './pilots.mjs'
import { dialogueShot } from './dialogue-stage.mjs'

const marshal = { id: 'p-actor', name: 'Marshal', role: 'warden', maxHp: 90 }
const iron = { name: 'Ironwright', role: 'warden', controlled: true }
function pair(sigil = 'stone', guest = iron) {
  const start = { x: -9, z: 3, hp: 82, xp: 25, level: 1, kills: 1, rev: 7, sigil: null, guarding: false }
  const end = { ...start, xp: 50, kills: 2, level: 2, rev: 8 }
  return [{
    action: 'strike', via: guest.controlled ? 'companion_turn' : 'act_in_world',
    before: start, after: end, turn: 2, member: { ...guest }, delivery: 'bold',
    foe: { id: 'e-2', name: 'wraith 3', kind: 'wraith', hp: 6, maxHp: 18, x: -14, z: 3, level: 1 },
    damage: 6, counter: 0,
  }, {
    action: 'attune', via: 'act_in_world', before: { ...end }, after: { ...end, rev: 9, sigil },
  }]
}

function cut(rows, who = marshal, part = battleScenes(rows, who).at(-1)) {
  return storyboard(part, rows, sequence(who, rows), who)
}

test('the last close-up belongs to the choosing captain, the finishing move to the guest', () => {
  const rows = pair()
  const original = cut(rows.slice(0, 1))
  const played = cut(rows)
  assert.deepEqual(played.slice(0, -1), original.slice(0, -1))
  assert.equal(played.at(-2).end.self.name, 'Ironwright')
  assert.equal(played.at(-2).end.self.xp, 50)
  assert.equal(played.at(-1).line.speaker, 'Marshal')
  assert.equal(played.at(-1).line.text, 'Stone. I’ll go first.')
  assert.equal(played.at(-1).start.self.name, 'Marshal')
  assert.equal(played.at(-1).start.self.sigil, 'stone')
  assert.equal(played.at(-1).context, 'Captain · MCP · Stone')
  assert.equal(played.at(-1).gain, 'Level 2 · 50 XP')
  assert.equal(played.at(-1).index, 1)
  assert.equal(played.at(-1).partner, undefined)
  assert.doesNotMatch(played.at(-1).summary, /guest|Ironwright|Bold|\+25/)
  assert.equal(played.length, original.length)
  rows[1].via = '/world/act'
  assert.equal(cut(rows).at(-1).context, 'Captain · Direct · Stone')
})

test('a link includes just the adjacent decision it witnessed, even after a later change', () => {
  const rows = pair()
  const before = rows.slice(0, 1)
  const old = sceneFragment(before, battleScenes(before, marshal)[0])
  assert.equal(old, '#scene=8-8')
  const part = battleScenes(rows, marshal)[0]
  const recent = sceneFragment(rows, part)
  assert.equal(recent, '#scene=8-8~9')
  const later = { ...marshal, sigil: 'bloom', xp: 300, level: 7 }
  const changes = [{ action: 'move', before: { rev: 6 }, after: { rev: 7 } }, ...rows,
    { action: 'attune', via: '/world/act', before: rows[1].after, after: { ...rows[1].after, rev: 10, sigil: 'bloom' } }]
  const current = findScene(changes, sceneRange(recent), later)
  assert.deepEqual(current, { ...part, from: 1, to: 1, attune: 2 })
  assert.equal(cut(changes, later, current).at(-1).line.sigil, 'stone')
  const past = findScene(changes, sceneRange(old), later)
  assert.equal(cut(changes, later, past).at(-1).line.text, 'Oh… still standing.')
  assert.equal(findScene(before, sceneRange(recent), later), undefined)
  assert.equal(findScene(changes.slice(2), sceneRange(recent), later), undefined)
  for (const bad of ['8-8~8', '8-8~10', '8-8~09', '8-8~9~10', '8-8~9&token=abc', '4-8~9',
    '9007199254740991-9007199254740991~9007199254740992']) {
    assert.equal(sceneRange('#scene=' + bad), undefined, bad)
  }
})

test('a missing, interrupted or ambiguous first choice never overrides the original ending', () => {
  for (const edit of [
    ([, v]) => { delete v.via },
    ([, v]) => { v.via = 'companion_turn' },
    ([, v]) => { v.member = { ...iron } },
    ([, v]) => { v.after.sigil = 'not-a-sigil' },
    ([, v]) => { v.before.sigil = 'ember' },
    ([, v]) => { delete v.before.sigil },
    ([, v]) => { v.after.rev++ },
    ([, v]) => { v.before.xp += 25; v.after.xp += 25 },
    ([, v]) => { v.after.hp-- },
    ([, v]) => { v.action = 'train' },
    ([, v]) => { v.turn = 3 },
    ([, v]) => { v.delivery = 'bold' },
    ([, v]) => { v.foe = { id: 'e-2' } },
    ([, v]) => { v.response = { damage: 4 } },
    ([k]) => { k.before.xp = 50 },
    ([k]) => { k.before.level = 3 },
    ([k, v]) => { k.before.kills = -1; k.after.kills = v.before.kills = v.after.kills = 0 },
    ([k, v]) => { k.after.kills = v.before.kills = v.after.kills = 1 },
    ([k]) => { k.after.rev--; k.before.rev-- },
    ([k]) => { delete k.via },
    ([k]) => { k.damage = 5 },
    ([k, v]) => { k.after.hp = v.before.hp = v.after.hp = 0 },
    ([k, v]) => { k.after.level = v.before.level = v.after.level = 1 },
    ([k, v]) => { k.after.xp = v.before.xp = v.after.xp = 26 },
    ([k, v]) => { k.after.sigil = v.before.sigil = 'bloom' },
    rows => rows.splice(1, 0, { action: 'move' }),
  ]) {
    const rows = pair()
    edit(rows)
    const part = battleScenes(rows, marshal)[0]
    assert.equal(part.attune, undefined, String(edit))
    assert.equal(findScene(rows, sceneRange('#scene=8-8~9'), marshal), undefined, String(edit))
  }
  for (const who of [null, { ...marshal, role: 'seer' }, { ...marshal, name: 'Unknown' }]) {
    assert.equal(battleScenes(pair(), who)[0].attune, undefined)
  }
})

test('each sigil preview uses the same voice, facial timing and emblem as the historical choice', () => {
  const heard = new Set()
  for (const { name, role } of pilots) {
    for (const sigil of ['ember', 'stone', 'bloom']) {
      const actor = { name, role }
      const rows = pair(sigil, actor)
      const take = cut(rows, { ...marshal, ...actor }).at(-1)
      assert.equal(take.line.sigil, sigil, name + ' ' + sigil)
      const { reading, ...preview } = battleReadings(name)[readings.indexOf(sigil)]
      assert.equal(reading.toLowerCase(), sigil)
      assert.deepEqual(take.line, preview)
      assert.match(preview.sounds, /^[aeiouAEIOUmfsldtn ]+$/u)
      assert.equal(preview.sounds.split(' ').length, preview.text.split(' ').length, preview.text)
      assert.ok(preview.duration > 1.2 && preview.duration <= 3.25, preview.text + ' ' + preview.duration)
      const poses = preview.keys.map(k => performanceAt(preview, k.at))
      assert.ok(poses.some(p => p.open > 0.5), name)
      assert.ok(poses.some(p => Math.abs(p.brow - poses[0].brow) > .24), name)
      const cast = dialogueShot(preview, undefined, 1, true)
      const start = cast.frame(0, false, 390, 844)
      const held = cast.frame(2000, true, 390, 844)
      assert.equal(held.sigil.type, sigil)
      assert.ok(start.sigil.size < held.sigil.size)
      assert.equal(held.mark(name).acting.open, 0)
      assert.deepEqual(cast.frame(3000, true, 390, 844).sigil, held.sigil)
      assert.ok(held.sigil.size > .09)
      heard.add(preview.text)
    }
  }
  assert.equal(heard.size, 39)
})

test('thirteen different resting head angles look at the emblem, then meet the lens', (t) => {
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    t.after(() => actor.dispose())
    const face = actor.root.getObjectByName('facePaint')
    for (const score of battleReadings(name).filter(line => line.sigil)) {
      const shot = dialogueShot(score, undefined, 1, true)
      function sample(ms, reduced = false) {
        const take = shot.frame(ms, reduced, 1280, 720)
        const { x, z, yaw, acting } = take.mark(name)
        actor.root.position.set(x, 0.1, z)
        actor.root.rotation.y = yaw
        actor.update(0.03)
        actor.poseForRoster(undefined, 1, acting)
        const forward = face.getWorldDirection(new Vector3())
        const lens = new Vector3(0, take.center, take.distance).sub(face.getWorldPosition(new Vector3()))
        const offset = Math.atan2(forward.x, forward.z) - Math.atan2(lens.x, lens.z)
        return { offset, acting, sigil: take.sigil }
      }
      sample(0)
      const first = sample(1000 * score.accent)
      const lead = sample(1000 * (score.change - 0.025))
      const settled = Math.ceil(1000 * score.duration)
      const end = sample(settled)
      const still = sample(settled, true)
      const id = name + ' ' + score.sigil
      assert.ok(first.offset > 0.25 && first.offset < 0.46, id + ' look ' + first.offset)
      assert.ok(first.acting.glint > 0.75 && first.acting.gaze > 0.03, id)
      assert.ok(lead.acting.gaze < 0.008 && lead.offset > end.offset + 0.17, id)
      for (const held of [end, still]) {
        assert.ok(Math.abs(held.offset) < 0.077, id + ' return ' + held.offset)
        assert.ok(Math.abs(held.acting.gaze) < 0.008, id)
        assert.equal(held.acting.glint, 0)
        assert.equal(held.acting.open, 0)
      }
      assert.deepEqual(end.sigil, still.sigil)
    }
  }
})
