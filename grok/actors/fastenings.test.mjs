import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Color, Matrix4, Ray, Triangle, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { inspectionTurn } from '../inspection-turn.mjs'
import { partyPortrait } from '../lenses.mjs'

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

// The fingers can clear the printed panels while dipping into a coat or
// a strand of hair. Compare the posed surfaces in the hand's local frame.
function clearHand(hand, layers, where) {
  const count = (mesh) => (mesh.geometry.index ?? mesh.geometry.attributes.position).count
  const bounds = new Box3()
  const glove = []
  for (let i = 0; i < count(hand); i += 3) {
    const face = triangle(hand, i)
    bounds.expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c)
    glove.push(face)
  }
  const patch = new Triangle(),
    region = new Box3()
  for (const layer of layers) {
    const matrix = new Matrix4().copy(hand.matrixWorld).invert().multiply(layer.matrixWorld)
    for (let i = 0; i < count(layer); i += 3) {
      triangle(layer, i, patch)
      region.makeEmpty()
      region.expandByPoint(patch.a.applyMatrix4(matrix))
      region.expandByPoint(patch.b.applyMatrix4(matrix))
      region.expandByPoint(patch.c.applyMatrix4(matrix))
      if (!bounds.intersectsBox(region)) continue
      for (const face of glove) {
        if (!region.intersectsTriangle(face)) continue
        if (pierces(face, patch) || pierces(patch, face)) {
          assert.fail(where + ' crosses ' + layer.parent.name + '/' + layer.name)
        }
      }
    }
  }
}

test('party hands clear the coat, sash, hair and thigh in every seat', (t) => {
  t.mock.method(Math, 'random', () => 0)
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      const parts = (...bones) =>
        bones.flatMap((key) =>
          actor.root.getObjectByName(key).children.filter((mesh) => mesh.isMesh),
        )
      const hands = parts('wrist-1', 'wrist1', 'hand-1', 'hand1')
      const layers = parts('chest', 'hip-1', 'hip1', 'mantle', 'tresses')
      assert.ok(hands.length >= 4 && layers.length >= 4)
      for (let seat = 0; seat < 4; seat++) {
        actor.update(0.73)
        actor.poseForRoster(seat, 4)
        actor.root.updateMatrixWorld(true)
        for (const hand of hands) {
          clearHand(hand, layers, name + ' seat ' + seat + ' ' + hand.parent.name)
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('Herald’s loose coat clears the wrist as the Party turns back to front', (t) => {
  t.mock.method(Math, 'random', () => 0.75 / 4)
  const actor = createActor('ranger', 'Herald')
  try {
    const { yaw } = partyPortrait(4, 1280, 720).offsets[0]
    const turn = inspectionTurn()
    const parts = (bone) => actor.root.getObjectByName(bone).children.filter((m) => m.isMesh)
    const coat = parts('chest'),
      fingers = parts('wrist1')
    assert.ok(fingers.length && coat.length)
    for (let frame = 0; frame < 86; frame++) {
      const now = (frame * 1000) / 36
      if (frame === 15) turn.step((-2 * Math.PI) / 3, now)
      if (frame === 52) turn.step(0, now)
      actor.root.rotation.y = yaw + turn.sample(now)
      actor.update(frame ? 1 / 36 : 0)
      actor.poseForRoster(0, 4)
      if (frame < 52) continue
      actor.root.updateMatrixWorld(true)
      for (const hand of fingers) clearHand(hand, coat, 'Herald wrist at frame ' + frame)
    }
  } finally {
    actor.dispose()
  }
})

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
