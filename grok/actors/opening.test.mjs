import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { pilots } from '../pilots.mjs'
import { createActor } from '../actors.mjs'
import { fieldOfView } from '../framing.mjs'
import { openingPortrait } from '../lenses.mjs'

// One ray to each feature is enough to test every pair of pilots, regardless
// of who occupies the remaining seats. Use the real cuffs and animated hair.
test('every captain leaves eyes, mouth and chin visible on the phone start screen', (t) => {
  t.mock.method(Math, 'random', () => 0)
  const rigs = pilots.map(({ role, name }) => {
    const actor = createActor(role, name)
    const head = actor.root.getObjectByName('head')
    const meshes = []
    for (const side of [-1, 1]) actor.root.getObjectByName('grip' + side).visible = false
    actor.root.traverseVisible((part) => {
      if (part.isMesh) meshes.push(part)
    })
    return { name, actor, head, meshes }
  })
  const ray = new Raycaster()
  try {
    for (const [width, height, count] of [
      [320, 568, 3],
      [390, 844, 4],
    ]) {
      const { center, distance, offsets, zoom } = openingPortrait(count, width, height)
      const camera = new PerspectiveCamera(fieldOfView, width / height, 0.08, 300)
      camera.position.set(0, center, distance)
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const pose = (actor, seat) => {
        const { x, z, yaw } = offsets[seat]
        actor.root.position.set(x, 0.1, z)
        actor.root.rotation.y = seat ? yaw : 0
        actor.update(0)
        actor.poseForRoster(seat, count)
        actor.root.updateMatrixWorld(true)
      }
      const features = []
      for (const { actor, head, name } of rigs) {
        for (const seat of offsets.keys()) {
          pose(actor, seat)
          for (const xyz of [
            [-0.066, 0.064, 0.151],
            [0.066, 0.064, 0.151],
            [0, -0.111, 0.116],
            [0, -0.045, 0.128],
          ]) {
            const point = head.localToWorld(new Vector3(...xyz))
            const pixel = point.clone().project(camera)
            assert.ok(Math.abs(pixel.x) < 0.94, name + ' horizontal margin')
            features.push({ name, seat, point })
          }
        }
      }
      for (const { actor, meshes, name } of rigs) {
        for (const seat of offsets.keys()) {
          pose(actor, seat)
          for (const feature of features) {
            if (feature.seat === seat || feature.name === name) continue
            const to = feature.point.clone().sub(camera.position)
            ray.far = to.length()
            ray.set(camera.position, to.normalize())
            const hit = ray.intersectObjects(meshes, false)[0]
            assert.ok(!hit, name + ' obscures ' + feature.name + ' at ' + width)
          }
        }
      }
    }
  } finally {
    for (const { actor } of rigs) actor.dispose()
  }
})
