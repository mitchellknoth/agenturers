import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Raycaster, Vector3 } from 'three'
import { packPigments } from './surface-light.mjs'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { patch } from './cloth.mjs'

test('wrapping a painted panel joins its lighting but leaves both texture edges intact', () => {
  function ring(turn, segments) {
    return patch(segments, 2, (u, v) => [Math.sin(u * turn), v, Math.cos(u * turn), u, v, 1])
  }
  const wrapped = ring(2 * Math.PI, 16)
  const open = ring(1.92 * Math.PI, 16)
  const corner = ring(2 * Math.PI, 4)
  function seam(g) {
    const { normal, uv } = g.attributes
    const columns = normal.count / 3 - 1
    const a = columns + 1,
      b = a + columns
    assert.deepEqual([uv.getX(a), uv.getX(b)], [0, 1])
    return new Vector3()
      .fromBufferAttribute(normal, a)
      .dot(new Vector3().fromBufferAttribute(normal, b))
  }
  assert.ok(seam(wrapped) > 0.99999)
  assert.ok(seam(open) < 0.95)
  assert.ok(seam(corner) < 0.05)
})

test('bare necks and collars join on one continuous painted surface', () => {
  const open = new Set([
    'Pathfinder',
    'Runekeeper',
    'Glasswing',
    'Thorn',
    'Astrolabe',
    'Goldveil',
    'Augur',
  ])
  for (const { name, role } of pilots.filter((p) => open.has(p.name))) {
    const a = createActor(role, name)
    try {
      const jacket = a.root.getObjectByName('jacket')
      const local = new Mesh(jacket.geometry, jacket.material)
      const { opening } = local.geometry.attributes
      for (const x of [-0.021, 0.012])
        for (const y of [0.556, 0.578, 0.608]) {
          const ray = new Raycaster(new Vector3(x, y, 1), new Vector3(0, 0, -1))
          const hits = ray.intersectObject(local, false).filter((h) => h.point.z > 0)
          assert.equal(hits.length, 1, name)
          const { a, b, c } = hits[0].face
          assert.ok(
            [a, b, c].every((i) => opening.getX(i) > 0.95),
            name,
          )
        }
    } finally {
      a.dispose()
    }
  }
})

test('the Pathfinder glove and exposed finger pads keep distinct paint in both hand poses', () => {
  const actor = createActor('ranger', 'Pathfinder')
  const covered = createActor('warden', 'Marshal')
  try {
    const pad = new Color(0xd8a97e).lerp(new Color(0xb47668), 0.16).getHex()
    const ink = new Color(),
      point = new Vector3(),
      closed = new Vector3()
    for (const side of [-1, 1]) {
      const wrist = (a) => a.root.getObjectByName('wrist' + side).children.find((x) => x.isMesh)
      const mesh = wrist(actor)
      assert.equal(mesh.material.onBeforeCompile, wrist(covered).material.onBeforeCompile)
      assert.ok(!wrist(covered).geometry.attributes.complexion.array.some(Boolean))
      const { color, complexion } = mesh.geometry.attributes
      assert.ok(complexion?.normalized)
      let tips = 0,
        glove = 0
      for (let i = 0; i < color.count; i++) {
        const dye = ink.fromBufferAttribute(color, i).getHex()
        if (dye === 0x383631) {
          assert.equal(complexion.getX(i), 0)
          glove++
        }
        if (dye === pad || dye === 0xd8a97e) {
          mesh.morphTargetInfluences[0] = 0
          mesh.getVertexPosition(i, point)
          mesh.morphTargetInfluences[0] = 1
          mesh.getVertexPosition(i, closed)
          assert.equal(complexion.getX(i), 1)
          if (point.distanceTo(closed) > 0.02) tips++
        }
      }
      assert.ok(tips > 0 && glove > 0)
    }
  } finally {
    actor.dispose()
    covered.dispose()
  }
})

test('packing linear vertex colors preserves every sRGB channel level on a covered surface', () => {
  const palette = Array.from(
    { length: 256 },
    (_, v) => (v << 16) | ((255 - v) << 8) | ((v + 139) % 256),
  )
  const batch = new BufferGeometry()
  batch.setAttribute(
    'position',
    new Float32BufferAttribute(new Float32Array(3 * palette.length), 3),
  )
  batch.setAttribute(
    'color',
    new Float32BufferAttribute(
      palette.flatMap((rgb) => new Color(rgb).toArray()),
      3,
    ),
  )
  packPigments(batch, [batch])
  const { color, complexion } = batch.attributes
  const actual = new Color()
  assert.equal(color.array.byteLength + complexion.array.byteLength, 7 * palette.length)
  for (const [i, rgb] of palette.entries()) {
    assert.equal(actual.fromBufferAttribute(color, i).getHex(), rgb)
    assert.equal(complexion.getX(i), 0)
  }
})
