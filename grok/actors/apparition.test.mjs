import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { sigilApparition } from './apparition.mjs'

const cue = { type: 'ember', x: 1, y: -0.35, z: 2, size: 0.14, time: 1.25, power: 0.7 }
function snapshot(root) {
  root.updateMatrixWorld()
  const state = []
  root.traverse((obj) => {
    if (obj.isMesh)
      state.push([obj.matrixWorld.toArray(), obj.material.color.toArray(), obj.material.opacity])
  })
  return state
}

for (const type of ['ember', 'stone', 'bloom']) {
  test(type + ' holds, seeks and stays inside the portrait allowance', () => {
    const scene = new T.Scene()
    const signal = sigilApparition(scene)
    const frame = { ...cue, type }
    signal.pose(frame)
    const [root] = scene.children
    const held = snapshot(root)
    assert.equal(held.length, 3)
    assert.deepEqual(root.position.toArray(), [frame.x, frame.y, frame.z])
    assert.equal(root.scale.x, frame.size)
    signal.pose({ ...frame, time: 0 })
    assert.notDeepEqual(snapshot(root), held)
    signal.pose({ ...frame, power: 0 })
    assert.notDeepEqual(snapshot(root), held)
    const point = new T.Vector3()
    for (let i = 0; i < 60; i++) {
      signal.pose({ ...frame, time: i * 0.1, power: i % 2 })
      scene.updateMatrixWorld()
      const solid = new T.Box3()
      let triangles = 0
      root.traverse((obj) => {
        if (!obj.isMesh) return
        const { geometry, material } = obj
        triangles += geometry.index.count / 3
        const attr = geometry.attributes.position
        for (let j = 0; j < attr.count; j++) {
          point
            .fromBufferAttribute(attr, j)
            .applyMatrix4(obj.matrixWorld)
            .sub(root.position)
            .divideScalar(frame.size)
          assert.ok(Math.hypot(point.x, point.y) <= 0.75)
          if (!material.transparent) solid.expandByPoint(point)
        }
      })
      assert.ok(triangles < 3600)
      assert.ok(solid.max.y > 0.39 && solid.min.y < -0.45)
      assert.ok(solid.max.z - solid.min.z > 0.1)
    }
    signal.pose(null)
    assert.equal(root.visible, false)
    signal.pose(frame)
    assert.equal(scene.children.length, 1)
    assert.equal(root.visible, true)
    assert.deepEqual(snapshot(root), held)
    signal.clear()
  })
}

test('replacement and repeated clear release each owned resource exactly once', () => {
  const scene = new T.Scene(),
    other = new T.Group()
  scene.add(other)
  const signal = sigilApparition(scene)
  signal.clear()
  signal.pose(null)
  for (const type of ['ember', 'stone', 'bloom', 'ember']) {
    signal.pose({ ...cue, type })
    assert.equal(scene.children.length, 2)
    const root = scene.children[1]
    const owned = new Set()
    root.traverse((obj) => {
      if (obj.isMesh) owned.add(obj.geometry).add(obj.material)
    })
    assert.equal(owned.size, 5)
    let count = 0
    for (const item of owned)
      item.addEventListener('dispose', () => {
        assert.ok(owned.delete(item))
        count++
      })
    signal.pose({ ...cue, type, time: 2 })
    signal.pose(null)
    assert.equal(count, 0)
    signal.pose({ ...cue, type: type === 'ember' ? 'stone' : 'ember' })
    assert.equal(count, 5)
    assert.equal(root.parent, null)
    signal.clear()
    signal.clear()
    assert.deepEqual(scene.children, [other])
  }
})
