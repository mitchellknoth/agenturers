import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { pilots } from '../pilots.mjs'
import { createActor } from '../actors.mjs'
import { fieldOfView } from '../framing.mjs'
import { closePartyPortrait, openingPortrait } from '../lenses.mjs'

// One ray to each feature is enough to test every pair of pilots, regardless
// of who occupies the remaining seats. Use the real cuffs and animated hair.
test('lineups keep eyes, mouth and chin clear on opening and Party zoom cameras', (t) => {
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
    for (const [width, height, count, lens, turn = 0] of [
      [320, 568, 3, openingPortrait],
      [390, 844, 4, openingPortrait],
      [320, 568, 2, closePartyPortrait],
      [390, 844, 3, closePartyPortrait],
      [390, 844, 4, closePartyPortrait],
      [320, 568, 4, closePartyPortrait, -Math.PI / 6],
      [768, 1024, 4, closePartyPortrait, Math.PI / 6],
      [568, 320, 2, closePartyPortrait],
      [568, 320, 4, closePartyPortrait],
      [1280, 720, 3, closePartyPortrait],
    ]) {
      const { center, distance, offsets, zoom } = lens(count, width, height, turn)
      assert.equal(offsets.length, count)
      const camera = new PerspectiveCamera(fieldOfView, width / height, 0.08, 300)
      camera.position.set(0, center, distance)
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const pose = (actor, seat) => {
        const { x, z, yaw, lift = 0 } = offsets[seat]
        actor.root.position.set(x, 0.1 + lift, z)
        actor.root.rotation.y = lens === openingPortrait && !seat ? 0 : yaw + turn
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
            if (lens === closePartyPortrait) {
              const y = (1 - pixel.y) * height / 2
              assert.ok(y > 70 && y < height - (width < 500 ? 120 : 80), name + ' controls at ' + width)
            }
            features.push({ name, seat, point })
          }
        }
      }
      for (const { actor, meshes, name } of rigs) {
        for (const seat of offsets.keys()) {
          pose(actor, seat)
          // Cull in the posed world space before testing individual triangles.
          const bounds = meshes.map(mesh => new Box3().setFromObject(mesh, true))
          for (const feature of features) {
            if (feature.seat === seat || feature.name === name) continue
            const to = feature.point.clone().sub(camera.position)
            ray.far = to.length()
            ray.set(camera.position, to.normalize())
            const candidates = meshes.filter((_, i) => ray.ray.intersectsBox(bounds[i]))
            const hit = ray.intersectObjects(candidates, false)[0]
            assert.ok(!hit, name + ' obscures ' + feature.name + ' at ' + width)
          }
        }
      }
    }
  } finally {
    for (const { actor } of rigs) actor.dispose()
  }
})
