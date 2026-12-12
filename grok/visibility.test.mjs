import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { visibility } from './visibility.mjs'

test('a composite road fixture is hidden only while it blocks a revealed actor', () => {
  const view = visibility(),
    camera = new PerspectiveCamera(45, 16 / 9, 0.08, 300)
  camera.position.set(0, 3.4, 10)
  const hero = new Vector3(),
    guardian = new Vector3(5, 0, -3)
  camera.lookAt(0, 1.4, 0)
  camera.updateMatrixWorld()
  const bounds = (x, y, z) =>
    new Box3(new Vector3(x - 0.65, y, z - 0.65), new Vector3(x + 0.65, y + 3.8, z + 0.65))
  view.beginView(hero, guardian)
  assert.equal(view.obstructs(bounds(0, 0, 5)), false, 'roster preview has no reveals')
  view.reveal(camera, hero, 2.65)
  assert.equal(view.obstructs(bounds(0, 0, 5)), true)
  assert.equal(view.obstructs(bounds(5, 0, 5)), false, 'beside the sightline')
  assert.equal(view.obstructs(bounds(0, 0, -6)), false, 'behind the hero')
  assert.equal(view.obstructs(bounds(0, 12, 5)), false, 'above the sightline')
  const second = bounds(2.5, 0, 3.5)
  assert.equal(view.obstructs(second), false)
  view.reveal(camera, guardian, 4.9)
  assert.equal(view.obstructs(second), true, 'guardian has its own sightline')
  view.beginView(hero, null)
  assert.equal(view.obstructs(second), false)
})
