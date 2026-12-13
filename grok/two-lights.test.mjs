import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, PerspectiveCamera, Scene } from 'three'
import { towns } from './settlements.mjs'
import { elevation } from './terrain-surface.mjs'
import { townInstruments } from './town-instruments.mjs'

function yard() {
  const scene = new Scene()
  const { setLights, update } = townInstruments(scene, towns, elevation)
  const root = scene.getObjectByName('cinderwatch-lights')
  const camera = new PerspectiveCamera()
  const draw = (dt = 0, field = true, blocked = false) =>
    update(camera, dt, field, { obstructs: () => blocked })
  return { root, camera, draw, setLights }
}

test('the empty stand is distinct from absent data and both panes use the latest public count', () => {
  const { root, draw, setLights } = yard()
  draw()
  assert.equal(root.visible, false)
  const glass = root.children.find((m) => m.material.isShaderMaterial)
  const { level, time } = glass.material.uniforms
  for (const count of [0, 1, 1, 2, 1, 0]) {
    setLights(['empty', 'waiting', 'paired'][count])
    draw()
    assert.equal(root.visible, true)
    assert.equal(level.value, count)
    assert.equal(time.value, 0)
    assert.ok(root.children.includes(glass))
  }
  for (const missing of [null, undefined, false, '1', 0, 'unknown', -1, 0.5, 3]) {
    setLights('paired')
    draw()
    setLights(missing)
    draw()
    assert.equal(root.visible, false)
    assert.equal(level.value, 0)
  }
})

test('motion stops with the stage clock and both meshes clear together outside the yard', () => {
  const { root, camera, draw, setLights } = yard()
  const { time } = root.children.find((m) => m.material.isShaderMaterial).material.uniforms
  setLights('waiting')
  draw(0.05)
  assert.equal(time.value, 0.05)
  draw(0.05, false)
  assert.equal(root.visible, false)
  draw(0.05, true, true)
  assert.equal(root.visible, false)
  for (const { x, z } of towns.slice(1)) {
    camera.position.set(x, 2, z)
    draw(0.05)
    assert.equal(root.visible, false)
  }
  camera.position.set(0, 2, 0)
  setLights('paired')
  draw(0)
  assert.equal(root.visible, true)
  assert.equal(time.value, 0.05)
})

test('one grounded stand with one shadow caster and a bounded pair of glass lanterns', () => {
  const { root } = yard()
  const { x, y, z } = root.position
  assert.equal(y, elevation(x, z))
  const bounds = new Box3().setFromObject(root)
  assert.ok(bounds.min.y < y && bounds.max.y > y + 1.5)
  assert.equal(root.children.length, 2)
  assert.equal(root.children.filter((m) => m.castShadow).length, 1)
  let triangles = 0
  for (const { geometry } of root.children)
    triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3
  assert.ok(triangles <= 1500)
})

test('the phone wide lens may pull back beyond the yard while the party stays in town', () => {
  const scene = new Scene()
  const { setLights, update } = townInstruments(scene, towns, elevation)
  const root = scene.getObjectByName('cinderwatch-lights')
  const camera = new PerspectiveCamera()
  camera.position.set(-11.71, 3.67, 14.25)
  setLights('paired')
  for (const town of towns) {
    update(camera, 0, true, { obstructs: () => false }, town)
    assert.equal(root.visible, town === towns[0])
  }
})
