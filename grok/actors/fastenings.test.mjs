import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Color, Matrix4, Ray, Triangle, Vector3 } from 'three'
import { createActor } from '../actors.mjs'

// The batches combine several pattern pieces. Locate a material by its dye,
// without depending on the draw order or vertex offsets in the merged mesh.
function textile(chest, dye) {
  const ink = new Color()
  for (const mesh of chest.children) {
    const attr = mesh.geometry?.attributes.color
    if (!attr || mesh.geometry.index) continue
    const faces = []
    for (let i = 0; i < attr.count; i += 3) {
      if (ink.fromBufferAttribute(attr, i).getHex() === dye) faces.push(i)
    }
    if (faces.length) return { mesh, faces }
  }
  assert.fail('Missing dyed cloth ' + dye.toString(16))
}

function triangle(mesh, index, out = new Triangle()) {
  const attr = mesh.geometry.index
  const read = (i, p) => mesh.getVertexPosition(attr ? attr.getX(i) : i, p)
  read(index, out.a)
  read(index + 1, out.b)
  read(index + 2, out.c)
  return out
}

test('Marshal’s ivory hem stays in front of the dark lining as the coat bends', () => {
  const actor = createActor('warden', 'Marshal')
  try {
    const chest = actor.root.getObjectByName('chest')
    const facing = textile(chest, 0xe4c7a7)
    const lining = textile(chest, 0x43232c)
    const ray = new Ray(new Vector3(), new Vector3(0, 0, -1))
    const point = new Vector3(),
      hit = new Vector3()
    let samples = 0
    for (let frame = 0; frame < 30; frame++) {
      if (frame === 10) actor.play('strike')
      actor.update(1 / 30, frame < 10, frame < 10 ? 0.4 : 0)
      const behind = lining.faces.map((i) => triangle(lining.mesh, i)).filter((t) => t.a.x > 0)
      for (const i of facing.faces) {
        const face = triangle(facing.mesh, i)
        face.getMidpoint(point)
        if (point.y > -0.24) continue
        ray.origin.copy(point).setZ(1)
        for (const { a, b, c } of behind) {
          if (ray.intersectTriangle(a, b, c, false, hit)) {
            samples++
            assert.ok(point.z > hit.z - 1e-4, 'lining visible at ' + point.toArray())
          }
        }
      }
    }
    assert.ok(samples > 30, 'tested overlapping layers')
  } finally {
    actor.dispose()
  }
})

const ray = new Ray(),
  hit = new Vector3()
function pierces({ a, b, c }, other) {
  function crosses(p, q) {
    ray.origin.copy(p)
    ray.direction.subVectors(q, p).normalize()
    return (
      ray.intersectTriangle(other.a, other.b, other.c, false, hit) &&
      hit.distanceToSquared(p) < q.distanceToSquared(p)
    )
  }
  return crosses(a, b) || crosses(b, c) || crosses(c, a)
}

test('Pathfinder’s bracer stays clear of the pouch flap from rest through the stride and return swing', (t) => {
  t.mock.method(Math, 'random', () => 0.25)
  const actor = createActor('ranger', 'Pathfinder')
  try {
    const chest = actor.root.getObjectByName('chest')
    const { mesh, faces } = textile(chest, 0x61503e)
    const flap = faces.map((i) => triangle(mesh, i))
    const bounds = new Box3().setFromPoints(flap.flatMap((t) => [t.a, t.b, t.c]))
    const bracer = chest.getObjectByName('hand-1').getObjectByName('bracer')
    const count = (bracer.geometry.index ?? bracer.geometry.attributes.position).count
    const tri = new Triangle(),
      matrix = new Matrix4()
    for (const speed of [0, 3.3, 7, 16, 0]) {
      if (!speed) actor.play('strike')
      for (let i = 0; i < 65; i++) {
        actor.update(1 / 60, speed > 0, speed / 60, !speed)
        bracer.updateWorldMatrix(true, false)
        matrix.copy(chest.matrixWorld).invert().multiply(bracer.matrixWorld)
        for (let k = 0; k < count; k += 3) {
          triangle(bracer, k, tri)
          tri.a.applyMatrix4(matrix)
          tri.b.applyMatrix4(matrix)
          tri.c.applyMatrix4(matrix)
          if (!bounds.intersectsTriangle(tri)) continue
          for (const face of flap) {
            assert.ok(
              !pierces(tri, face) && !pierces(face, tri),
              'bracer at ' + speed + ' frame ' + i,
            )
          }
        }
      }
    }
  } finally {
    actor.dispose()
  }
})
