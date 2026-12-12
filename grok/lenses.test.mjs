import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { fieldOfView } from './framing.mjs'
import { blocksLeader, portraitLens, roadLens } from './lenses.mjs'

const screens = [
  [320, 568],
  [390, 844],
  [640, 320],
  [844, 390],
  [768, 1024],
  [960, 540],
  [1280, 720],
  [1920, 1080],
]

test('inspect keeps the head between the controls and leaves room for boot and hair tips', () => {
  for (const [w, h] of screens) {
    for (const detail of ['full', 'face', 'outfit']) {
      const lens = portraitLens(detail, w, h)
      const camera = new PerspectiveCamera(fieldOfView, w / h, 0.08, 300)
      camera.position.set(0, lens.center, lens.distance)
      camera.zoom = lens.zoom
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const screen = (x, y) => new Vector3(x, y, 0.16).project(camera)
      const margin = w < 730 ? 69 : 0
      const crown = screen(0, 2.014)
      const chin = screen(-0.158, 1.61)
      assert.ok(((1 - crown.y) * h) / 2 > margin, [w, h, detail, 'crown'])
      assert.ok(chin.x > -1 && ((1 + chin.y) * h) / 2 > (w < 730 ? 105 : 0), [w, h, detail, 'chin'])
      if (detail === 'full') {
        const toe = screen(0.28, 0.092)
        assert.ok(toe.x < 1 && ((1 + toe.y) * h) / 2 > (w < 730 ? 105 : 0), [w, h, 'feet'])
      }
    }
  }
})

test('road framing keeps the leader in view and lifts the feet above the action bar', () => {
  const pitch = 0.15
  const sin = Math.sin(pitch),
    cos = Math.cos(pitch)
  for (const [w, h] of screens) {
    const bar = h < 550 ? 92 : 153
    const { distance, lift, pan } = roadLens(w, h, bar, 1)
    const target = new Vector3(pan, 1.07 + lift * cos, -lift * sin)
    const camera = new PerspectiveCamera(fieldOfView, w / h, 0.08, 300)
    camera.position.copy(target).add(new Vector3(0, sin * distance, cos * distance))
    camera.lookAt(target)
    camera.updateMatrixWorld()
    const top = new Vector3(0, 1.925, 0).project(camera)
    const toe = new Vector3(0, 0, 0).project(camera)
    assert.ok(top.x > -0.8 && top.y < 1 && ((1 + toe.y) * h) / 2 >= bar, [w, h, top.y, toe.y])
    assert.ok((top.y - toe.y) * 0.5 >= 0.38, [w, h, 'height'])
  }
})

test('local occlusion distinguishes the sightline from neighbors and the far side of the leader', () => {
  const hero = new Vector3(-1.5, 0.5, -6)
  assert.ok(blocksLeader(hero, new Vector3(-0.5, 0.2, -2)))
  assert.ok(!blocksLeader(hero, new Vector3(-1.5, 0.2, -2)))
  assert.ok(!blocksLeader(hero, new Vector3(-1.5, 0.5, -6.1)))
  assert.ok(!blocksLeader(hero, new Vector3(-0.5, 2, -2)))
  assert.ok(!blocksLeader(hero, new Vector3(0, 0.5, 2)))
})
