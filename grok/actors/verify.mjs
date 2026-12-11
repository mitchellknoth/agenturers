// Run with Node after npm ci. Exercises only the public factory and the Three scene graph.
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { createActor } from '../actors.mjs'

function pose(root) {
  root.updateMatrixWorld(true)
  const result = []
  root.traverse((node) => {
    if (node.isMesh && node.visible) result.push(...node.matrixWorld.elements)
  })
  return result
}
for (const kind of ['warden', 'seer', 'ranger', 'wraith', 'golem', 'king']) {
  const a = createActor(kind),
    b = createActor(kind)
  const scene = new Group()
  scene.add(a.root, b.root)
  let first, second
  a.root.traverse((o) => {
    if (o.isMesh && !first) first = o
  })
  b.root.traverse((o) => {
    if (o.isMesh && !second) second = o
  })
  assert.notEqual(first, second)
  assert.equal(first.geometry, second.geometry)
  assert.equal(first.material, second.material)
  const previous = pose(b.root)
  a.root.position.set(-12, 0, 18)
  a.root.rotation.y = 0.83
  a.update(0.13, true)
  for (const [action, effect] of [
    ['strike', kind === 'ranger' ? 'nock' : kind === 'seer' ? 'seal' : 'slash'],
    ['mark', 'seal'],
    ['guard', 'ward'],
    ['hit', 'sparks'],
    ['level', 'ascent'],
  ]) {
    a.play(action)
    a.update(action === 'strike' ? 0.27 : 0.16, false)
    assert.equal(a.root.getObjectByName(effect).visible, true, kind + ' ' + action)
    a.update(2, false)
    assert.equal(a.root.getObjectByName(effect).visible, false)
  }
  a.play('rest')
  a.update(0.8, false)
  assert.ok(a.root.getObjectByName('body').position.y < 0)
  assert.deepEqual(pose(b.root), previous)
  a.play('die')
  a.update(1, false)
  const fallen = pose(a.root)
  a.play('strike')
  a.update(0.5, true)
  assert.deepEqual(pose(a.root), fallen)
  assert.ok(a.root.position.equals(new Vector3(-12, 0, 18)))
  assert.equal(a.root.rotation.y, 0.83)
  let releases = 0
  first.geometry.addEventListener('dispose', () => releases++)
  a.dispose()
  a.dispose()
  assert.equal(releases, 0)
  b.dispose()
  assert.equal(releases, 1)
  assert.equal(scene.children.length, 0)
}
console.log('Six actor kinds passed pose, animation, root ownership, sharing and disposal checks.')
