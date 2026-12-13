import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  Raycaster,
  ShaderMaterial,
  Vector3,
} from 'three'
import { bakeFringe } from './face-paint.mjs'

test('an indexed crown and a batch of loose triangles cast the same shadow', () => {
  const crown = new BufferGeometry()
  crown.setAttribute(
    'position',
    new Float32BufferAttribute(
      [-0.1, 0.05, 0.16, 0.1, 0.05, 0.16, -0.1, 0.2, 0.16, 0.1, 0.2, 0.16],
      3,
    ),
  )
  crown.setIndex([0, 1, 2, 2, 1, 3])
  const coverage = (geometry) => {
    const head = new Group()
    const face = new Mesh(
      new BufferGeometry(),
      new ShaderMaterial({
        uniforms: { fringe: { value: null } },
      }),
    )
    face.name = 'facePaint'
    head.add(face, new Mesh(geometry))
    bakeFringe(head)
    const data = face.material.uniforms.fringe.value.image.data
    head.children.forEach((mesh) => {
      mesh.material.dispose()
      mesh.geometry.dispose()
    })
    return data
  }
  const expected = coverage(crown.toNonIndexed())
  assert.equal(expected.filter((v) => v === 255).length, 64 * 48)
  assert.deepEqual(coverage(crown), expected)
})

test('face paint follows the pilot portrait order and stays attached through a full turn', () => {
  for (const [i, { role, name }] of pilots.entries()) {
    const hero = createActor(role, name)
    try {
      const face = hero.root.getObjectByName('facePaint')
      assert.ok(face?.isMesh, name)
      assert.equal(face.parent.name, 'head')
      // The atlas normalizes ink and stipple by the linear paper channels.
      const paper = face.material.uniforms.ground.value.toArray()
      assert.ok(paper.every((c) => Number.isFinite(c) && c > 0), pilots[i].name)
      assert.deepEqual(face.material.uniforms.cell.value.toArray(), [i % 4, Math.floor(i / 4)])
      const { position, normal, uv } = face.geometry.attributes
      assert.equal(uv.count, position.count)
      for (const a of [position, normal, uv]) assert.ok(a.array.every(Number.isFinite), name)
      for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        hero.root.rotation.y = angle
        hero.update(0)
        hero.poseForRoster()
        hero.root.updateMatrixWorld()
        assert.ok(face.matrixWorld.equals(face.parent.matrixWorld), name)
      }
    } finally {
      hero.dispose()
    }
  }
})

test('identical heroes share the paint but sample their own eyelids at draw time', () => {
  const a = createActor('ranger', 'Pathfinder')
  const b = createActor('ranger', 'Pathfinder')
  try {
    const first = a.root.getObjectByName('facePaint')
    const next = b.root.getObjectByName('facePaint')
    assert.equal(first.geometry, next.geometry)
    assert.equal(first.material, next.material)
    a.root.getObjectByName('lashes').scale.y = 0.08
    b.root.getObjectByName('lashes').scale.y = 1
    for (const face of [first, next, first]) {
      face.onBeforeRender()
      assert.equal(first.material.uniforms.openLid.value, face === first ? 0.08 : 1)
    }
  } finally {
    a.dispose()
    b.dispose()
  }
})

test('all thirteen heads have distinct closed surfaces and both eyes lie between their lids', () => {
  const shapes = new Set()
  for (const { name, role } of pilots) {
    const hero = createActor(role, name)
    try {
      const { geometry, material } = hero.root.getObjectByName('facePaint')
      const { position, uv } = geometry.attributes
      shapes.add(createHash('sha256').update(position.array).digest('hex'))

      // A closed, consistently wound mesh has one reverse edge for every
      // directed edge. Include the two poles seen from below and overhead.
      const edges = new Set()
      const indices = geometry.index.array
      for (let i = 0; i < indices.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const start = indices[i + j]
          const end = indices[i + ((j + 1) % 3)]
          assert.notEqual(start, end, name)
          edges.add(start * position.count + end)
        }
      }
      assert.equal(edges.size, indices.length, name)
      for (const edge of edges) {
        assert.ok(
          edges.has((edge % position.count) * position.count + Math.floor(edge / position.count)),
          name,
        )
      }

      // Project two independent anatomical landmarks onto the painted
      // surface. Rear vertices share the same x/y but are outside the mask.
      const { x: top, y: bottom } = material.uniforms.lash.value
      for (const side of [-1, 1]) {
        let hits = 0
        for (let i = 0; i < position.count; i++) {
          if (position.getZ(i) <= 0.14) continue
          if (Math.abs(position.getY(i) - 0.054) >= 0.01) continue
          if (Math.abs(position.getX(i) * side - 0.074) >= 0.017) continue
          const horizontal = (uv.getX(i) - 0.5) * side
          assert.ok(horizontal > 0.175 && horizontal < 0.341, name)
          assert.ok(uv.getY(i) > top && uv.getY(i) < bottom, name)
          hits++
        }
        assert.ok(hits >= 2, name)
      }
    } finally {
      hero.dispose()
    }
  }
  assert.equal(shapes.size, pilots.length)
})

test('the painted nose sits at the bridge tip and both reflections fall inside the lids', () => {
  const ray = new Raycaster(new Vector3(0, -0.019, 1), new Vector3(0, 0, -1))
  for (const { name, role } of pilots) {
    const hero = createActor(role, name)
    try {
      const face = hero.root.getObjectByName('facePaint')
      const { lash, glints } = face.material.uniforms
      const { x, y, z, w } = glints.value
      for (const [u, v] of [
        [x, y],
        [1 - z, w],
      ]) {
        assert.ok(u > 0.19 && u < 0.3, name)
        assert.ok(v > lash.value.x + 0.015 && v < lash.value.y - 0.015, name)
      }
      // Trace in head space. In the atlas the little nose mark is two
      // thirds of the way down each cell, well above the mouth.
      const local = new Mesh(face.geometry, face.material)
      const [{ uv }] = ray.intersectObject(local, false)
      assert.ok(Math.abs(uv.x - 0.5) < 0.001 && Math.abs(uv.y - 2 / 3) < 0.021, name)
    } finally {
      hero.dispose()
    }
  }
})

test('the painted mouth sits between two sculpted lip edges in profile', () => {
  for (const { name, role } of pilots) {
    const hero = createActor(role, name)
    try {
      const { position, uv } = hero.root.getObjectByName('facePaint').geometry.attributes
      // Sample along the painted centerline. Use texture height so this also
      // checks the registration on pilots with longer and shorter chins.
      const profile = []
      for (let i = 0; i < position.count; i++) {
        if (position.getZ(i) > 0.1 && Math.abs(uv.getX(i) - 0.5) < 0.0001)
          profile.push([uv.getY(i), position.getZ(i)])
      }
      profile.sort(([a], [b]) => a - b)
      function depth(v) {
        const next = profile.findIndex(([t]) => t >= v)
        assert.ok(next > 0, name)
        const [a, z] = profile[next - 1],
          [b, q] = profile[next]
        return z + ((q - z) * (v - a)) / (b - a)
      }
      const smile = name === 'Goldveil'
      const upper = depth(smile ? 0.755 : 0.78)
      const seam = depth(0.81)
      const lower = depth(smile ? 0.87 : 0.835)
      const fold = depth(0.915)
      assert.ok(Math.min(upper, lower) > seam + 0.0005, name)
      assert.ok(lower > fold && upper < depth(0.612), name)
    } finally {
      hero.dispose()
    }
  }
})

test('the projected fringe is specific to each cut, shared per rig and released with it', () => {
  const a = createActor('seer', 'Runekeeper')
  const twin = createActor('seer', 'Runekeeper')
  const b = createActor('seer', 'Glasswing')
  const shadow = (actor) => actor.root.getObjectByName('facePaint').material.uniforms.fringe.value
  try {
    const mask = shadow(a)
    assert.equal(mask, shadow(twin))
    assert.notDeepEqual(mask.image.data, shadow(b).image.data)
    assert.ok(mask.image.data.some((v) => v > 0) && mask.image.data.some((v) => v === 0))
    let released = 0
    mask.addEventListener('dispose', () => released++)
    a.dispose()
    assert.equal(released, 0)
    twin.dispose()
    assert.equal(released, 1)
  } finally {
    a.dispose()
    twin.dispose()
    b.dispose()
  }
})

test('a stationary frame never strands a pilot in the middle of a blink', () => {
  const actor = createActor('ranger', 'Pathfinder')
  try {
    const eye = actor.root.getObjectByName('lashes')
    for (let i = 0; i < 4.5 * 60 && eye.scale.y > 0.35; i++) actor.update(1 / 60)
    assert.ok(eye.scale.y <= 0.35)
    actor.update(0)
    assert.equal(eye.scale.y, 1)
  } finally {
    actor.dispose()
  }
})
