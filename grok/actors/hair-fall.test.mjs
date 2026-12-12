import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Matrix4, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { crosses } from './clearance-probe.mjs'

const longCuts = [
  'Runekeeper',
  'Glasswing',
  'Thorn',
  'Astrolabe',
  'Oathkeeper',
  'Goldveil',
  'Augur',
]
function hero(name) {
  return createActor(pilots.find((p) => p.name === name).role, name)
}

// Both surfaces are indexed and both move. Sample the rendered vertices,
// including the skin matrices and morphs, before testing edges both ways.
function deformed(mesh) {
  const {
    index,
    attributes: { position },
  } = mesh.geometry
  const points = Array.from({ length: position.count }, (_, i) =>
    mesh.getVertexPosition(i, new Vector3()),
  )
  const vertex = (i) => points[index ? index.getX(i) : i]
  const triangles = []
  for (let i = 0; i < (index ?? position).count; i += 3) {
    const vertices = [vertex(i), vertex(i + 1), vertex(i + 2)]
    triangles.push({ vertices, box: new Box3().setFromPoints(vertices) })
  }
  return triangles
}

for (const [name, move, end] of [
  ['Runekeeper', 'party', 5],
  ['Glasswing', 'guard', 25],
  ['Thorn', 'walk', 69],
  ['Astrolabe', 'sprint', 83],
  ['Oathkeeper', 'mark', 38],
  ['Goldveil', 'idle', 64],
  ['Augur', 'rest', 82],
]) {
  test(name + ' keeps the locks clear of the train during ' + move, (t) => {
    t.mock.method(Math, 'random', () => 0.25)
    const a = hero(name)
    try {
      const speed = move === 'sprint' ? 16 : move === 'walk' ? 3.3 : 0
      const battle = ['guard', 'mark', 'rest'].includes(move)
      // The tuft caught the collar four frames into the last turn only
      // after the side and trail springs had settled at walking speed.
      function approach(velocity, frames) {
        a.update(0)
        for (let f = 1; f <= frames; f++) {
          if (f === 13 || f === 79) a.root.rotation.y += Math.PI * 0.5
          if (f === 36 || f === 57) a.root.rotation.y -= Math.PI * 0.94
          a.update(1 / 60, !!velocity, velocity / 60, false)
        }
      }
      if (move === 'sprint') {
        approach(0, 108)
        approach(3.3, 108)
        approach(speed, end)
      } else {
        for (let f = 1; f <= end; f++) {
          if (f === 15 && battle) a.play(move)
          a.update(1 / 60, !!speed, speed / 60, battle)
          if (move === 'party') a.poseForRoster(0, 4)
        }
      }
      a.root.updateMatrixWorld(true)
      const hair = a.root.getObjectByName('looseHair')
      const train = a.root.getObjectByName('train')
      const relative = new Matrix4().copy(train.matrixWorld).invert().multiply(hair.matrixWorld)
      assert.ok(!crosses(deformed(hair), deformed(train), relative))
    } finally {
      a.dispose()
    }
  })
}

test('rear locks cover the short lining below the crown', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  const ray = new Raycaster()
  for (const name of longCuts) {
    const a = hero(name)
    try {
      const hair = a.root.getObjectByName('looseHair').clone(false)
      let total = 0,
        lining = 0
      for (const y of [0.015, -0.055, -0.1, -0.16, -0.22, -0.28, -0.34]) {
        for (let i = -8; i <= 8; i++) {
          ray.set(new Vector3(i * 0.024, y, -1.45), new Vector3(0, 0, 1))
          const hit = ray.intersectObject(hair, false).find((h) => h.point.z < -0.06)
          if (!hit) continue
          total++
          // The undercoat is the darker .82 pigment. Identify what the
          // camera hits even if the lock UVs move to a new part of the atlas.
          const dye = hair.geometry.attributes.pigment.getX(hit.face.a)
          if (Math.abs(dye - 0.82) < 0.001) lining++
        }
      }
      assert.ok(total >= 55 && lining / total < 0.28, name + ' lining ' + lining + '/' + total)
    } finally {
      a.dispose()
    }
  }
})

test('chin-length curls turn back beside the jaw before the nose in profile', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  for (const name of ['Thorn', 'Oathkeeper']) {
    const a = hero(name)
    try {
      const hair = a.root.getObjectByName('looseHair')
      const head = a.root.getObjectByName('head')
      a.root.updateMatrixWorld(true)
      const frame = head.matrixWorld.clone().invert().multiply(hair.matrixWorld)
      const p = new Vector3()
      let hits = 0
      for (let i = 0; i < hair.geometry.attributes.position.count; i++) {
        hair.getVertexPosition(i, p).applyMatrix4(frame)
        if (p.y > 0 || p.y < -0.19 || p.z < 0.1) continue
        hits++
        assert.ok(p.z < 0.212, name + ' forward edge ' + p.z)
      }
      assert.ok(hits > 30)
    } finally {
      a.dispose()
    }
  }
})

test('two copies share the cut but can turn, pose and retire independently', () => {
  const road = hero('Glasswing'),
    studio = hero('Glasswing')
  try {
    const hair = road.root.getObjectByName('looseHair'),
      still = studio.root.getObjectByName('looseHair')
    assert.equal(hair.geometry, still.geometry)
    assert.notEqual(hair.skeleton, still.skeleton)
    const p = hair.geometry.attributes.position
    const guide = hair.geometry.attributes.skinWeight
    let index = 0
    for (let i = 0; i < p.count; i++) {
      assert.equal(guide.getX(i) + guide.getY(i), 1)
      if (guide.getY(i) === 1 && p.getY(i) < p.getY(index)) index = i
    }
    assert.ok(p.getY(index) < -0.4)
    const at = (mesh) => mesh.getVertexPosition(index, new Vector3())
    studio.poseForRoster(0, 4)
    const base = at(still)
    const start = at(hair)
    for (let frame = 0; frame < 30; frame++) road.update(1 / 60, true, 16 / 60)
    assert.ok(at(hair).distanceTo(start) > 0.02)
    assert.deepEqual(at(still), base)
    hair.skeleton.computeBoneTexture()
    let releases = 0
    hair.skeleton.boneTexture.addEventListener('dispose', () => releases++)
    road.dispose()
    road.dispose()
    assert.equal(releases, 1)
    assert.deepEqual(at(still), base)
  } finally {
    road.dispose()
    studio.dispose()
  }
})
