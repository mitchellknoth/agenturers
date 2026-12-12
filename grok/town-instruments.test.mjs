import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three'
import { aimYaw, fieldOfView } from './framing.mjs'
import { roadLens } from './lenses.mjs'
import { towns } from './settlements.mjs'
import { elevation } from './terrain-surface.mjs'
import { townInstruments } from './town-instruments.mjs'
import { townHouses } from './town-houses.mjs'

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
  const { homes } = townHouses(new Scene(), towns, elevation, new MeshBasicMaterial())
  assert.equal(homes.length, 5 * towns.length)
  for (const { home, town } of homes) {
    const { root, vane } = fixtures[town]
    const axis = home.position.clone().sub(root.position).setY(0).normalize()
    let start = Infinity,
      end = -Infinity
    const vertices = home.geometry.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      home.localToWorld(p.fromBufferAttribute(vertices, i))
      start = Math.min(start, p.sub(root.position).dot(axis))
    }
    for (const mesh of root.children) {
      const pos = mesh.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i)
        const extent =
          mesh === vane ? Math.hypot(p.x, p.z) : mesh.localToWorld(p).sub(root.position).dot(axis)
        end = Math.max(end, extent)
      }
    }
    assert.ok(start - end > 0.02, 'insufficient clearance at ' + home.name)
  }
})

test('the cast bell clears the compact HUD at the end of the Cinderwatch road', () => {
  const { fixtures } = townInstruments(new Scene(), towns, elevation)
  const root = fixtures[2].root
  const positions = root.children[0].geometry.attributes.position
  const rim = []
  // Only the bronze casting and its ornaments extend this far in
  // front of or behind the timber posts. Include the full upper ring.
  for (let i = 0; i < positions.count; i++) {
    const p = new Vector3().fromBufferAttribute(positions, i)
    if (Math.abs(p.z) > 0.42) rim.push(root.localToWorld(p))
  }
  assert.ok(rim.length > 100)
  const dst = towns[2]
  for (const [width, height] of [
    [320, 568],
    [390, 844],
  ]) {
    const aspect = width / height
    const camera = new PerspectiveCamera(fieldOfView, aspect, 0.08, 300)
    const pitch = 0.15
    const yaw = aimYaw(towns[0], dst, aspect)
    const { pan, lift, distance } = roadLens(width, height, 168, 1)
    const forward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw))
    const right = new Vector3(forward.z, 0, -forward.x)
    const center = new Vector3(dst.x, elevation(dst.x, dst.z) + 1.07, dst.z)
    center.addScaledVector(right, pan).addScaledVector(forward, -lift * Math.sin(pitch))
    center.y += lift * Math.cos(pitch)
    camera.position.copy(center).addScaledVector(forward, distance * Math.cos(pitch))
    camera.position.y += distance * Math.sin(pitch)
    camera.lookAt(center)
    camera.updateMatrixWorld(true)
    const rows = rim.map((p) => height * (1 - p.clone().project(camera).y) * 0.5)
    assert.ok(Math.min(...rows) > 150, width + 'px top of bell ' + Math.min(...rows))
    assert.ok(Math.max(...rows) < height - 168, 'bell below the command bar')
  }
})
