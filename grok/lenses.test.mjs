import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { fieldOfView, aimYaw } from './framing.mjs'
import {
  blocksSightline,
  partyPortrait,
  closePartyPortrait,
  portraitLens,
  roadLens,
  followYaw,
  heading,
} from './lenses.mjs'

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

test('a requested target stays to the right of the hero within the close phone lens', () => {
  const hero = { x: 3, z: -7 }
  for (const [w, h] of screens) {
    const { distance, pan } = roadLens(w, h, 153, 1)
    const tangent = Math.tan((fieldOfView * Math.PI) / 360)
    for (const radius of [2.8, 7, 10, 18, 30]) {
      for (let i = 0; i < 16; i++) {
        const phi = (i * Math.PI) / 8
        const x = radius * Math.sin(phi),
          z = radius * Math.cos(phi)
        const point = { x: hero.x + x, z: hero.z + z }
        const yaw = followYaw(hero, point, w / h, aimYaw(hero, point, w / h))
        const right = x * Math.cos(yaw) - z * Math.sin(yaw)
        const deep = -x * Math.sin(yaw) - z * Math.cos(yaw)
        const screen = (right - pan) / (((distance + deep) * tangent * w) / h)
        assert.ok(right > 0 && Math.abs(screen) < 0.88, [w, h, radius, i, screen])
      }
    }
  }
  for (const turns of [-3, 0, 7]) {
    const base = turns * 2 * Math.PI
    assert.equal(heading(base), 'ahead')
    assert.equal(heading(base + Math.PI / 2), 'right')
    assert.equal(heading(base - Math.PI / 4), 'ahead left')
    assert.equal(heading(base + Math.PI), 'behind')
  }
})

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
  assert.ok(blocksSightline(hero, new Vector3(-0.5, 0.2, -2)))
  assert.ok(!blocksSightline(hero, new Vector3(-1.5, 0.2, -2)))
  assert.ok(!blocksSightline(hero, new Vector3(-1.5, 0.5, -6.1)))
  assert.ok(!blocksSightline(hero, new Vector3(-0.5, 2, -2)))
  assert.ok(!blocksSightline(hero, new Vector3(0, 0.5, 2)))
})

test('group portraits frame the active party with room for faces and camera controls', () => {
  for (const [w, h] of screens) {
    for (const size of [1, 2, 3, 4]) {
      const { distance, center, zoom, offsets } = partyPortrait(size, w, h)
      const camera = new PerspectiveCamera(fieldOfView, w / h, 0.08, 300)
      camera.position.set(0, center, distance)
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      assert.equal(offsets.length, size)
      const at = (x, y, z) => new Vector3(x, y, z).project(camera)
      const check = w + '×' + h + ' · ' + size
      const centers = []
      for (const { x, z } of offsets) {
        for (const edge of [-0.18, 0.18]) {
          const face = at(x + edge, 1.842, z + 0.15)
          assert.ok(Math.abs(face.x) < 0.97, check + ' cheeks')
          const eyeLine = (h * (1 - face.y)) / 2
          assert.ok(
            eyeLine > 65 && eyeLine < h - (w < 730 ? 114 : 65),
            check + ' eye height ' + eyeLine,
          )
        }
        centers.push(at(x, 1.842, z).x)
      }
      centers.sort((a, b) => a - b)
      for (let i = 1; i < size; i++)
        assert.ok(((centers[i] - centers[i - 1]) * w) / 2 > 54, check + ' face spacing')
    }
  }
})

test('Party zoom keeps each seat through a turn and puts both rear pilots on the step', () => {
  for (const angle of [0, Math.PI / 2, Math.PI]) {
    const { offsets, ...lens } = closePartyPortrait(3, 480, 240, angle)
    const { offsets: row, ...fallback } = partyPortrait(3, 480, 240, angle)
    assert.deepEqual(lens, fallback)
    assert.equal(offsets.length, row.length)
    assert.ok(offsets[2].x - offsets[0].x >= 0.78)
  }
  for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [568, 320], [1280, 720]]) {
    for (const count of [2, 3, 4]) {
      const front = closePartyPortrait(count, w, h)
      const tiered = count > 2 && w < h
      const wide = partyPortrait(count, w, h)
      assert.ok(front.zoom / front.distance > wide.zoom / wide.distance, [w, h, count].join(' '))
      assert.equal(front.offsets.length, count)
      assert.equal(front.offsets.filter(p => p.lift).length, tiered ? 2 : 0)
      assert.equal(front.offsets[0].lift, undefined)
      for (const p of front.offsets) {
        if (p.lift) {
          assert.equal(p.lift, front.rise)
          assert.ok(p.z < -0.85 && p.z > -1.6)
        } else assert.ok(p.z > -0.3)
      }
      for (let step = 1; step <= 24; step++) {
        const lens = closePartyPortrait(count, w, h, step * Math.PI / 12)
        assert.deepEqual(lens.offsets, front.offsets)
        assert.ok(lens.zoom <= front.zoom)
      }
    }
  }
})
