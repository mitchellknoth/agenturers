import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshBasicMaterial, Scene, Vector3, PerspectiveCamera, Texture } from 'three'
import { towns } from './settlements.mjs'
import { elevation } from './terrain-surface.mjs'
import { houseMaterial, townHouses } from './town-houses.mjs'
import { furnish } from './ornaments.mjs'
import { visibility } from './visibility.mjs'

test('the fifteen street fronts have closed foundations and leave every town service area clear', () => {
  const atlas = new Texture()
  const material = houseMaterial(atlas)
  const scene = new Scene()
  const { homes } = townHouses(scene, towns, elevation, material)
  let triangles = 0
  const world = new Vector3()
  assert.equal(material.map, atlas)
  assert.equal(new Set(homes.map((h) => h.home.name)).size, 15)
  for (const [town, { x, z }] of towns.entries()) {
    const group = homes.filter((h) => h.town === town)
    assert.equal(group.length, 5)
    for (const { home, bounds } of group) {
      assert.ok(home.isMesh && home.castShadow && home.receiveShadow)
      assert.equal(home.material, material)
      const { position, uv, normal, color } = home.geometry.attributes
      triangles += home.geometry.index.count / 3
      assert.equal(position.count, normal.count)
      assert.equal(position.count, color.count)
      assert.equal(position.count, uv.count)
      assert.ok(bounds.distanceToPoint(world.set(x, home.position.y, z)) > 6, home.name)
      let buried = 0,
        windows = 0,
        tiles = 0
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i),
          v = uv.getY(i)
        assert.ok((u === -1 && v === 0) || (u > 0 && u < 1 && v > 0 && v < 1), home.name)
        if (u >= 0 && u < 0.5 && v > 0.5) windows++
        if (u >= 0 && u < 0.25 && v < 0.5) tiles++
        assert.ok(
          world.fromBufferAttribute(normal, i).lengthSq() > 0.95,
          home.name + ' normal ' + i,
        )
        home.localToWorld(world.fromBufferAttribute(position, i))
        assert.ok(bounds.containsPoint(world))
        if (position.getY(i) < -1) {
          assert.ok(world.y < elevation(world.x, world.z), home.name)
          buried++
        }
      }
      assert.ok(windows && tiles && buried >= 8, home.name)
    }
  }
  assert.equal(scene.children.length, 15)
  assert.ok(triangles <= 43000)
})

test('the gate fires and colonnades leave the town buildings clear', () => {
  const { homes } = townHouses(new Scene(), towns, elevation, new MeshBasicMaterial())
  const p = new Vector3()
  let gates = 0,
    columns = 0,
    ruins = 0
  const check = (x, z, radius) => {
    for (const { home, bounds } of homes) {
      p.set(x, home.position.y, z)
      assert.ok(bounds.distanceToPoint(p) > radius, home.name + ' at ' + x + ',' + z)
    }
  }
  const noop = () => {}
  furnish(
    (type, c, x, y, z, w, h, d) => {
      // Uprights and their broad stone ribs.
      if (type === 'tower' && h > 2) {
        check(x, z, 2.02)
        ruins++
      }
    },
    () => 0.5,
    elevation,
    (x, y, z, gate) => {
      if (gate) {
        check(x, z, 2)
        gates++
      }
      return noop
    },
    (x, y, z) => {
      check(x, z, 1.2)
      columns++
      return noop
    },
  )
  assert.equal(gates, 2)
  assert.equal(columns, 12)
  assert.equal(ruins, 96)
})

test('the whole house clears the view when the camera looks through it at a pilot', () => {
  const { homes, update } = townHouses(new Scene(), towns, elevation, new MeshBasicMaterial())
  const camera = new PerspectiveCamera(42, 16 / 9, 0.1, 200)
  const sight = visibility()
  for (const { home } of homes) {
    const axis = home.getWorldDirection(new Vector3())
    const feet = home.position.clone().addScaledVector(axis, 5)
    feet.y = elevation(feet.x, feet.z)
    camera.position.copy(home.position).addScaledVector(axis, -5)
    camera.position.y += 2.5
    camera.lookAt(feet.clone().add(new Vector3(0, 1, 0)))
    camera.updateMatrixWorld(true)
    sight.beginView(feet)
    update(camera, true, sight)
    assert.ok(home.visible)
    sight.reveal(camera, feet, 2.7)
    update(camera, true, sight)
    assert.ok(!home.visible, home.name)
    sight.beginView(feet)
    update(camera, false, sight)
    assert.ok(homes.every(({ home }) => !home.visible))
  }
  camera.position.set(99, 12, 99)
  update(camera, true, sight)
  assert.ok(homes.every(({ home }) => !home.visible))
})
