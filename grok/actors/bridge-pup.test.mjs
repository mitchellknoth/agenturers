import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { atBridge } from '../dialogue.mjs'
import { dialogueShot } from '../dialogue-stage.mjs'
import { bridgePup } from './bridge-pup.mjs'

function position(actor, mark, count, dt) {
  actor.root.position.set(mark.x, 0.1 + (mark.lift ?? 0), mark.z)
  actor.root.rotation.y = mark.yaw
  actor.update(dt)
  actor.poseForRoster(undefined, count, mark.acting)
}

// Measure the rendered tongue vertices. A fixed height or the jaw's
// undeformed bind position will miss a laughing, shorter cast member.
function gap(face, tongue) {
  const point = new Vector3(), jaw = new Vector3()
  face.getVertexPosition(face.geometry.userData.chin, jaw).applyMatrix4(face.matrixWorld)
  let nearest = Infinity
  for (let i = 0; i < tongue.geometry.attributes.position.count; i++) {
    tongue.getVertexPosition(i, point).applyMatrix4(tongue.matrixWorld)
    nearest = Math.min(nearest, point.distanceTo(jaw))
  }
  return nearest
}

test('the bridge interruption lands on the speaking chin with both paws planted', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  const pup = bridgePup(new Group())
  const part = name => pup.root.getObjectByName(name)
  const pads = part('pupPaws'), tongue = part('pupTongue').children[0]
  const rail = part('bridgeRail').position.y * pup.root.scale.y
  const bounds = new Box3()
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    t.after(() => actor.dispose())
    const face = actor.root.getObjectByName('facePaint')
    const [lead, partner] = pilots.filter(p => p.name !== name).map(p => p.name)
    for (const party of [[name], [name, partner], [lead, partner, name]]) {
      const lines = atBridge(party)
      assert.equal(lines.filter(l => l.puppy).length, 1)
      const line = lines.find(l => l.puppy)
      assert.equal(line.speaker, name)
      const scene = dialogueShot(line, party.length > 1 ? partner : undefined, party.length > 1 ? 1 : -1)
      let previous = 0
      for (const time of [0, 1, line.jolt - 0.2, line.jolt, line.jolt + 0.2, line.duration]) {
        const shot = scene.frame(1000 * time, false, 390, 844)
        const mark = shot.mark(name)
        position(actor, mark, party.length, time - previous)
        previous = time
        pup.pose(face, shot.puppy)
        pup.root.updateMatrixWorld(true)
        const distance = gap(face, tongue)
        if (time === line.jolt) {
          assert.ok(mark.acting.blink > 0.95, name)
          assert.ok(distance < 0.00001, name + ' missed the lick')
        } else assert.ok(distance > 0.045, name + ' prolonged contact')
        if (time >= 1) {
          bounds.setFromObject(pads, true)
          assert.ok(Math.abs(bounds.min.y - rail) < 0.0001, name + ' sliding paw')
        }
      }
    }
  }
})

test('the reveal keeps both faces clear, then rests across pauses and reduced motion', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  const names = ['Marshal', 'Ironwright', 'Pathfinder']
  const line = atBridge(names)[2]
  const actors = names.slice(1).map(name => createActor(pilots.find(p => p.name === name).role, name))
  t.after(() => actors.forEach(a => a.dispose()))
  const pup = bridgePup(new Group())
  const from = new Vector3(), point = new Vector3(), ray = new Raycaster()
  const matrices = () => pup.root.children.map(p => p.matrixWorld.toArray())
  for (const [w, h] of [[320, 568], [560, 280], [1280, 720]]) {
    const scene = dialogueShot(line, names[1], 1)
    let previous = 0
    function draw(time, reduced = false) {
      const shot = scene.frame(time * 1000, reduced, w, h)
      actors.forEach((actor, i) => position(actor, shot.mark(names[i + 1]), 3, time - previous))
      previous = time
      pup.pose(actors[1].root.getObjectByName('facePaint'), shot.puppy)
      pup.root.updateMatrixWorld(true)
      from.set(0, shot.center, shot.distance)
      for (const actor of actors) {
        const face = actor.root.getObjectByName('facePaint')
        for (const [x, y, z] of [[-0.077, 0.053, 0.153], [0.077, 0.053, 0.153], [0, -0.07, 0.165]]) {
          point.set(x, y, z)
          face.localToWorld(point)
          ray.far = point.distanceTo(from)
          ray.set(from, point.sub(from).normalize())
          assert.equal(ray.intersectObject(pup.root).length, 0, 'covered face at ' + time)
        }
      }
    }
    for (const time of [0, 0.62, 1, line.jolt, 2.3, line.duration]) draw(time)
    const held = matrices()
    scene.pause()
    draw(line.duration + 20)
    assert.deepEqual(matrices(), held)
    draw(line.duration + 21, true)
    assert.deepEqual(matrices(), held)
  }
})
