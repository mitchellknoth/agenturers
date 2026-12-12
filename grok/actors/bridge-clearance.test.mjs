import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { storyAtRest } from '../trail-stories.mjs'
import { atBridge } from '../dialogue.mjs'
import { dialogueShot } from '../dialogue-stage.mjs'
import { crosses, deformed } from './clearance-probe.mjs'

function pose(actor, mark, dt, count) {
  actor.root.position.set(mark.x, 0.1, mark.z)
  actor.root.rotation.y = mark.yaw
  actor.update(dt)
  actor.poseForRoster(undefined, count, mark.acting)
  actor.root.updateMatrixWorld(true)
}

function clear(a, b, label) {
  const intoB = new Matrix4().copy(b.matrixWorld).invert().multiply(a.matrixWorld)
  assert.equal(crosses(deformed(a), deformed(b), intoB), false, label)
}

test('Goldveil’s forelock clears the shoulder during the solo downward glance', (t) => {
  t.mock.method(Math, 'random', () => 0.211)
  const actor = createActor('ranger', 'Goldveil')
  t.after(() => actor.dispose())
  const shot = dialogueShot(atBridge(['Goldveil'])[0], undefined, 1)
  const hair = actor.root.getObjectByName('looseHair')
  const trim = actor.root.getObjectByName('arm-1').getObjectByName('epaulet')
  for (let frame = 0; frame <= 80; frame++) {
    const view = shot.frame((frame * 1000) / 30, false, 390, 844)
    pose(actor, view.mark('Goldveil'), 1 / 30, 1)
    if (frame >= 72 && frame % 3 === 0) clear(hair, trim, 'frame ' + frame)
  }
})

test('Goldveil leaves room for Glasswing’s raised forearm', (t) => {
  t.mock.method(Math, 'random', () => 0.211)
  const left = createActor('ranger', 'Goldveil')
  const right = createActor('seer', 'Glasswing')
  t.after(() => {
    left.dispose()
    right.dispose()
  })
  const line = atBridge(['Goldveil', 'Glasswing'])[0]
  const shot = dialogueShot(line, 'Glasswing', 1)
  const forearm = (actor, side) =>
    actor.root.getObjectByName('hand' + side).children.filter((mesh) => mesh.isMesh)
  const sleeve = forearm(left, 1)
  const reply = forearm(right, -1)
  assert.ok(sleeve.length && reply.length)
  for (const ms of [0, 600, 1300, 2500]) {
    const view = shot.frame(ms, false, 1100, 620)
    pose(left, view.mark('Goldveil'), 1 / 30, 2)
    pose(right, view.mark('Glasswing'), 1 / 30, 2)
    for (const a of sleeve) {
      for (const b of reply) clear(a, b, ms + ' ms')
    }
  }
})

test('a raised hand and fringe leave the companion’s near eye clear on a phone', (t) => {
  t.mock.method(Math, 'random', () => 0.211)
  for (const [name, role, time] of [
    ['Marshal', 'warden', 1680],
    ['Goldveil', 'ranger', 1610],
  ]) {
    const speaker = createActor(role, name)
    const companion = createActor('seer', 'Glasswing')
    t.after(() => {
      speaker.dispose()
      companion.dispose()
    })
    const shot = dialogueShot(atBridge([name, 'Glasswing'])[2], 'Glasswing', 1)
    checkNearEye(speaker, name, companion, 'Glasswing', shot, 390, 844, time, -1)
  }
})

for (const [name, other, kills, width, height, time] of [
  ['Marshal', 'Runekeeper', 1, 390, 844, 560],
  ['Pathfinder', 'Marshal', 0, 320, 568, 0],
  ['Herald', 'Marshal', 0, 320, 568, 700],
]) {
  test(name + ' leaves the listener’s eye clear in the trail reaction', (t) => {
    t.mock.method(Math, 'random', () => 0.211)
    const party = [other, name].map((who) => pilots.find((p) => p.name === who))
    const [listener, speaker] = party.map((p) => createActor(p.role, p.name))
    t.after(() => {
      listener.dispose()
      speaker.dispose()
    })
    const scene = storyAtRest({ town: null, party, self: { ...party[0], hp: 90, maxHp: 90, kills } })
    const shot = dialogueShot(scene.lines.at(-1), other, -1)
    checkNearEye(speaker, name, listener, other, shot, width, height, time, 1)
  })
}

function checkNearEye(speaker, name, companion, other, shot, width, height, time, side) {
  for (const actor of [speaker, companion]) {
    for (const side of [1, -1]) actor.root.getObjectByName('grip' + side).visible = false
  }
  let view
  for (let ms = 0; ms <= time; ms += 70) {
    view = shot.frame(ms, false, width, height)
    pose(speaker, view.mark(name), 0.07, 2)
    pose(companion, view.mark(other), 0.07, 2)
  }
  const from = new Vector3(0, view.center, view.distance)
  const face = companion.root.getObjectByName('facePaint')
  const mesh = []
  speaker.root.traverseVisible((o) => {
    if (o.isMesh) mesh.push(o)
  })
  let checked = 0
  for (let i = 0; i < face.geometry.attributes.position.count; i++) {
    const p = face.getVertexPosition(i, new Vector3())
    if (p.z < 0.095 || Math.abs(p.x - side * 0.074) > 0.042 || Math.abs(p.y - 0.054) > 0.021) continue
    const v = p.applyMatrix4(face.matrixWorld).sub(from)
    const ray = new Raycaster(from, v.clone().normalize(), 0, v.length())
    const [hit] = ray.intersectObjects(mesh, false)
    assert.ok(!hit, name + ' ' + (hit?.object.name || hit?.object.parent.name))
    checked++
  }
  assert.ok(checked >= 6)
}
