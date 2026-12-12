import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Color, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

test('each hem, stole and facing samples just its own embroidery on the moving panels', () => {
  const plain = new Set(['Marshal', 'Ironwright', 'Watchtower', 'Herald'])
  let atlas
  for (const [tile, { name, role }] of pilots.entries()) {
    const actor = createActor(role, name)
    try {
      const skirt = actor.root.getObjectByName('panels')
      const { stitch, position } = skirt.geometry.attributes
      if (plain.has(name)) {
        assert.equal(stitch, undefined)
        assert.equal(skirt.material.defines.BROCADE, undefined)
        continue
      }
      assert.equal(stitch.count, position.count)
      assert.equal(stitch.array.BYTES_PER_ELEMENT, 2)
      assert.equal(skirt.material.defines.BROCADE, 1)
      atlas ??= skirt.material.uniforms.thread
      assert.equal(skirt.material.uniforms.thread, atlas)
      const cells = new Set()
      const cellAt = (i) => {
        const x = stitch.getX(i) * 4,
          y = stitch.getY(i) * 4
        if (!x && !y) return null
        for (const u of [x, y]) assert.ok(u % 1 > 0.04 && u % 1 < 0.96, name + ' lost the gutter')
        return Math.floor(x) + 4 * Math.floor(y)
      }
      const indices = skirt.geometry.index.array
      for (let i = 0; i < indices.length; i += 3) {
        const cell = cellAt(indices[i])
        assert.equal(cellAt(indices[i + 1]), cell, name + ' crosses cells')
        assert.equal(cellAt(indices[i + 2]), cell, name + ' crosses cells')
        if (cell !== null) cells.add(cell)
      }
      assert.deepEqual([...cells], tile === 3 ? [3, 13, 14] : [tile])
      const visible = new Set()
      const point = new Vector3(),
        sewn = new Vector3()
      for (let f = 0; f < 24; f++) {
        actor.update(1 / 30, true, 0.14)
        for (let j = 0; j < position.count; j++) {
          if (position.getY(j) > -0.15) continue
          skirt.getVertexPosition(j, point)
          if (point.distanceTo(sewn.fromBufferAttribute(position, j)) > 0.003)
            visible.add(cellAt(j))
        }
      }
      for (const cell of cells) assert.ok(visible.has(cell), name + ' has rigid trim on ' + cell)
    } finally {
      actor.dispose()
    }
  }
})

test('the sash and cross-belt stay behind the ivory coat facing at the waist', () => {
  const actor = createActor('warden', 'Marshal')
  try {
    const chest = actor.root.getObjectByName('chest')
    actor.root.updateMatrixWorld(true)
    const group = chest.children.filter((m) => m.isMesh)
    const ray = new Raycaster()
    const view = new Vector3(0, 0, -1).transformDirection(chest.matrixWorld)
    const swatch = new Color()
    let samples = 0
    for (const mesh of group) {
      const { color, position } = mesh.geometry.attributes
      if (!color) continue
      for (let i = 0; i < position.count; i += 3) {
        if (swatch.fromBufferAttribute(color, i).getHex() !== 0xe4c7a7) continue
        const a = new Vector3().fromBufferAttribute(position, i)
        const b = new Vector3().fromBufferAttribute(position, i + 1)
        const c = new Vector3().fromBufferAttribute(position, i + 2)
        // Sample inside the triangles as well as along the join. Above the
        // pinned section the facing intentionally disappears into the coat.
        for (let u = 1; u < 9; u++)
          for (let v = 1; v < 10 - u; v++) {
            const p = a
              .clone()
              .multiplyScalar(1 - (u + v) / 10)
              .addScaledVector(b, u / 10)
              .addScaledVector(c, v / 10)
            if (p.y < 0.027 || p.y > 0.14) continue
            samples++
            ray.set(chest.localToWorld(p).addScaledVector(view, -0.25), view)
            const hit = ray.intersectObjects(group, false)[0]
            if (hit.distance >= 0.2495) continue
            const pigment = hit.object.geometry.attributes.color
            // Only the facing's own narrow binding can cover it.
            assert.equal(
              pigment && swatch.fromBufferAttribute(pigment, hit.face.a).getHex(),
              0x442537,
              'buried facing',
            )
          }
      }
    }
    assert.ok(samples > 450)
  } finally {
    actor.dispose()
  }
})
