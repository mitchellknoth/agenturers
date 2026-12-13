import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { battleReadings, readings } from '../battle-scenes.mjs'
import { dialogueShot } from '../dialogue-stage.mjs'
import { fieldOfView } from '../framing.mjs'
import { pilots } from '../pilots.mjs'
import { performanceAt } from './diction.mjs'

const scenes = [
  ['Herald', 'guard', -1],
  ['Oathkeeper', 'bold', -1],
  ['Astrolabe', 'rest', 1],
]

function pilot(name) {
  const actor = createActor(pilots.find(p => p.name === name).role, name)
  for (const side of [-1, 1]) actor.root.getObjectByName('grip' + side).visible = false
  return actor
}

test('the elbow leads the wrist into a single gesture, leaving speech and the quiet hold intact', () => {
  for (const [name, mode] of scenes) {
    const line = battleReadings(name)[readings.indexOf(mode)]
    const plain = { ...line, look: undefined }
    const at = line.change ?? line.reach
    const lead = performanceAt(line, at - 0.36)
    assert.ok(lead.raise > lead.curl && lead.curl > 0, name)
    const held = performanceAt(line, at + 0.13)
    assert.equal(held.raise, 1)
    assert.equal(held.curl, 1)
    const quiet = performanceAt(line, 0, true)
    assert.deepEqual(quiet, performanceAt(line, at, true))
    for (const k of ['open', 'blink', 'raise', 'curl']) assert.equal(quiet[k], 0, k)
    let peaks = 0, prev = 0
    for (let i = 0; i <= 150; i++) {
      const time = line.duration * i / 150
      const pose = performanceAt(line, time)
      assert.ok(Object.values(pose).every(Number.isFinite), name)
      const expected = performanceAt(plain, time)
      for (const k of ['open', 'teeth', 'round', 'tongue']) assert.equal(pose[k], expected[k], k)
      if (pose.raise >= 0.999 && prev < 0.999) peaks++
      prev = pose.raise
    }
    assert.equal(peaks, 1, name)
    assert.equal(prev, 0, name)
  }
})

test('the speaking face and raised glove share the frame in Inspect and Journal', () => {
  for (const [name, mode, side] of scenes) {
    const actor = pilot(name)
    const { root } = actor
    const line = battleReadings(name)[readings.indexOf(mode)]
    const wrist = root.getObjectByName('wrist' + side)
    const glove = wrist.children.find(node => node.isMesh)
    const face = root.getObjectByName('facePaint')
    const point = new Vector3()
    try {
      for (const [w, h] of [[320, 568], [390, 844], [568, 280], [1280, 720]]) {
        const where = name + ' ' + w + '×' + h
        const shot = dialogueShot(line, undefined, 1, true)
        const camera = new PerspectiveCamera(fieldOfView, w / h, 0.08, 300)
        let raised = 0
        for (let i = 0; i <= 32; i++) {
          const view = shot.frame((line.duration * 1000 * i) / 32, false, w, h)
          const mark = view.mark(name)
          for (const x of Object.values(mark.acting)) assert.ok(typeof x === 'boolean' || Number.isFinite(x), where)
          root.rotation.y = mark.yaw
          root.position.set(mark.x, 0.1, mark.z)
          actor.update(i ? line.duration / 32 : 0)
          actor.poseForRoster(undefined, 1, mark.acting)
          root.updateMatrixWorld(true)
          if (mark.acting.curl < 0.95 || mark.acting.raise < 0.95) continue
          raised++
          camera.position.set(0, view.center, view.distance)
          camera.zoom = view.zoom
          camera.updateProjectionMatrix()
          camera.updateMatrixWorld()
          for (const feature of [[-0.077, 0.055, 0.16], [0.077, 0.055, 0.16], [0, -0.07, 0.165]]) {
            point.set(...feature).applyMatrix4(face.matrixWorld).project(camera)
            assert.ok(Math.abs(point.x) < 0.94 && Math.abs(point.y) < 0.73, where + ' face')
          }
          // The glove has to reach the actor’s mark, even if the lens could
          // fit a lowered hand. Sample inside the end of the middle finger.
          point.set(0, -0.281, 0.004).applyMatrix4(wrist.matrixWorld)
          assert.ok(point.y > 1.34, where + ' raised hand')
          if (name === 'Oathkeeper') assert.ok(Math.abs(point.x - mark.x - 0.1) < 0.07, where + ' pledge')
          else assert.ok((point.x - mark.x) * side > 0.17, where + ' outward')
          let fingers = 0
          for (let j = 0; j < glove.geometry.attributes.position.count; j++) {
            glove.getVertexPosition(j, point)
            if (point.y >= -0.28) continue
            fingers++
            point.applyMatrix4(glove.matrixWorld).project(camera)
            assert.ok(Math.abs(point.x) < 0.96 && Math.abs(point.y) < 0.78, where + ' fingers')
          }
          assert.ok(fingers > 40, where)
        }
        assert.ok(raised > 4, where)
      }
    } finally {
      actor.dispose()
    }
  }
})

test('the sleeve and bracer close across the exposed inside of Herald’s bent elbow', () => {
  const actor = pilot('Herald')
  try {
    for (const [joint, name, y, direction] of [
      ['arm-1', 'sleeve', -0.4, 1],
      ['hand-1', 'bracer', 0.09, -1],
    ]) {
      const mesh = actor.root.getObjectByName(joint).children.find(child => child.name === name)
      const ray = new Raycaster()
      // The geometry is in joint space. Look along each open barrel
      // from just outside the two hems and verify an outward facing cap.
      mesh.updateWorldMatrix(true, false)
      for (const x of [-0.012, 0, 0.012]) {
        ray.ray.origin.set(x, y, 0.005).applyMatrix4(mesh.matrixWorld)
        ray.ray.direction.set(0, direction, 0).transformDirection(mesh.matrixWorld)
        const hit = ray.intersectObject(mesh, false)[0]
        assert.ok(hit && hit.distance < 0.075, name)
        assert.ok(hit.face.normal.y * direction < -0.9, name)
      }
    }
  } finally {
    actor.dispose()
  }
})
