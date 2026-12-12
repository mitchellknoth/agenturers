import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, PerspectiveCamera, Scene, Vector3 } from 'three'
import { towns } from './settlements.mjs'
import { elevation } from './terrain-surface.mjs'
import { townInstruments } from './town-instruments.mjs'
import { settlements } from './dawn.mjs'

test('the instruments stand on the plaza perimeter, with a bounded shadow caster budget', () => {
  const { fixtures } = townInstruments(new Scene(), towns, elevation)
  const stoneRed = new Color(0x9e8d83).r
  let triangles = 0
  for (const [i, { root, bounds }] of fixtures.entries()) {
    const town = towns[i]
    assert.equal(root.position.y, elevation(root.position.x, root.position.z))
    assert.ok(bounds.distanceToPoint(new Vector3(town.x, root.position.y + 1, town.z)) > 3)
    assert.ok(bounds.max.y - root.position.y > 3.5)
    assert.equal(root.children.length, i === 1 ? 2 : 1)
    for (const mesh of root.children) {
      triangles += mesh.geometry.attributes.position.count / 3
      assert.ok(mesh.castShadow && mesh.receiveShadow)
    }
    // Each stone foot must intersect the actual slope at its four corners.
    const mesh = root.children[0]
    const pos = mesh.geometry.attributes.position,
      colors = mesh.geometry.attributes.color
    const point = new Vector3()
    let contacts = 0
    for (let j = 0; j < pos.count; j++) {
      if (Math.abs(colors.getX(j) - stoneRed) > 0.001) continue
      if (mesh.geometry.attributes.normal.getY(j) > -0.99) continue
      mesh.localToWorld(point.fromBufferAttribute(pos, j))
      assert.ok(point.y <= elevation(point.x, point.z), 'foundation underside must be buried')
      contacts++
    }
    assert.ok(contacts >= 6)
  }
  assert.ok(triangles < 6500, String(triangles))
})

test('only nearby field fixtures draw, and a zero motion delta holds the vane still', () => {
  const { fixtures, update } = townInstruments(new Scene(), towns, elevation)
  const camera = new PerspectiveCamera()
  const lodge = fixtures[1]
  camera.position.copy(lodge.root.position)
  const clear = { obstructs: () => false }
  update(camera, 0, true, clear)
  const initial = lodge.vane.rotation.y
  update(camera, 0, true, clear)
  assert.equal(initial, lodge.vane.rotation.y)
  update(camera, 0.2, true, clear)
  assert.notEqual(initial, lodge.vane.rotation.y)
  assert.equal(fixtures[2].root.visible, false)
  update(camera, 0, true, { obstructs: (box) => box === lodge.bounds })
  assert.equal(lodge.root.visible, false)
  update(camera, 0, false, clear)
  assert.ok(fixtures.every(({ root }) => !root.visible))
})

test('the training frame and the full rotating survey vane clear the existing rooflines', () => {
  const { fixtures } = townInstruments(new Scene(), towns, elevation)
  const lodge = fixtures[1].root,
    board = lodge.children[0]
  const corners = board.geometry.attributes.position
  let rim = 0
  for (let i = 0; i < corners.count; i++) {
    const p = new Vector3().fromBufferAttribute(corners, i)
    // The corner edges of the framed board span 2.38 units.
    if (Math.abs(Math.abs(p.x) - 1.19) > 0.0001) continue
    board.localToWorld(p)
    assert.ok(p.y - elevation(p.x, p.z) > 0.05, 'board corner must clear the sloped plaza')
    rim++
  }
  assert.ok(rim >= 8)
  // Project both meshes onto the horizontal line between their centers. A
  // positive gap separates every triangle, including between animation frames.
  const p = new Vector3()
  settlements(
    () => {},
    elevation,
    towns,
    (u, v, z0, height, treeRadius) => (type, color, x, y, z, w, h, d) => {
      if (treeRadius || (type !== 'tower' && type !== 'spire')) return
      for (const { root, bounds, vane } of fixtures) {
        if (bounds.max.y < y - h / 2 || bounds.min.y > y + h / 2) continue
        const dx = x - root.position.x,
          dz = z - root.position.z
        const dist = Math.hypot(dx, dz)
        if (dist > 7) continue
        const roofExtent = (type === 'tower' ? 0.55 : 0.52) * Math.max(w, d)
        for (const mesh of root.children) {
          const pos = mesh.geometry.attributes.position
          let reach = -Infinity
          for (let j = 0; j < pos.count; j++) {
            p.fromBufferAttribute(pos, j)
            if (mesh === vane) {
              reach = Math.max(reach, Math.hypot(p.x, p.z))
            } else {
              mesh.localToWorld(p).sub(root.position)
              reach = Math.max(reach, (p.x * dx + p.z * dz) / dist)
            }
          }
          assert.ok(
            dist - reach - roofExtent > 0.02,
            'insufficient clearance at ' + [x, y, z].join(', '),
          )
        }
      }
    },
  )
})
