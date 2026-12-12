import assert from 'node:assert/strict'
import { createActor } from '../actors.mjs'

// During the draw the Ranger braces the bow arm; the Seer raises both hands.
const pose = (kind) => {
  const a = createActor(kind)
  a.play('strike')
  a.update(0.19)
  const z = a.root.getObjectByName('arm1').rotation.z
  a.dispose()
  return z
}
assert.ok(Math.abs(pose('ranger') - pose('seer')) > 0.3, 'distinct draw and casting poses')

const { Scene, PerspectiveCamera, Vector3 } = await import('three')
const { strikeEffects } = await import('./strikes.mjs')
const { timing } = await import('./combat.mjs')
for (const [kind, style] of [
  ['warden', 'sweep'],
  ['ranger', 'flight'],
  ['seer', 'spell'],
  ['king', 'rend'],
  ['seer', 'brand'],
]) {
  const scene = new Scene(),
    camera = new PerspectiveCamera(),
    fx = strikeEffects(scene)
  const a = createActor(kind),
    b = createActor('warden')
  b.data = { role: 'warden' }
  b.root.position.set(0, 0, 4)
  scene.add(a.root, b.root)
  let impacts = 0
  const advance = (dt) =>
    fx.update(
      dt,
      () => true,
      () => impacts++,
      camera,
    )
  const { windup, travel } = timing(style)
  fx.start(a, b, style, 6)
  advance(windup - 0.01)
  assert.equal(scene.children.at(-1).children[0].visible, false)
  advance(0.02)
  assert.equal(scene.children.at(-1).children[0].visible, true)
  assert.equal(impacts, 0)
  advance(travel)
  advance(0.5)
  assert.equal(impacts, 1)
  assert.equal(scene.children.length, 2)
  fx.start(a, b, style, 8)
  advance(windup + travel * 0.5)
  let staticDamage = 0
  const settle = () =>
    fx.finishStatic(
      () => true,
      (_, amount) => (staticDamage += amount),
    )
  settle()
  settle()
  assert.equal(staticDamage, 8, 'motion preference may change after release')
  assert.equal(scene.children.length, 2)
  for (let i = 0; i < 50; i++) {
    b.update(1 / 48, true)
    const soles = ['ankle1', 'ankle-1'].map(
      (name) => b.root.getObjectByName(name).getWorldPosition(new Vector3()).y - 0.115,
    )
    assert.ok(Math.abs(Math.min(...soles)) < 0.025, 'support foot stays planted')
  }
  a.dispose()
  b.dispose()
}
console.log(
  'Class poses, release timing, single impacts, effect retirement and supporting-foot contact passed.',
)

// Translate the root at the stage's maximum hunt pace and measure each ankle
// across consecutive grounded frames, including at least one plant by each leg.
const runner = createActor('warden')
const last = [null, null],
  contacts = [0, 0]
for (let i = 0; i < 180; i++) {
  const dt = 1 / 120,
    dz = 16 * dt
  runner.root.position.z += dz
  runner.update(dt, true, dz)
  for (const [j, name] of ['ankle1', 'ankle-1'].entries()) {
    const foot = runner.root.getObjectByName(name).getWorldPosition(new Vector3())
    if (last[j] && Math.abs(foot.y - 0.115) < 0.0002 && Math.abs(last[j].y - 0.115) < 0.0002) {
      assert.ok(Math.abs(foot.z - last[j].z) < 0.002, 'grounded sprint ankle slides')
      contacts[j]++
    }
    last[j] = foot
  }
}
assert.ok(
  contacts.every((n) => n > 6),
  'both sprint stance periods sampled',
)
runner.dispose()

// Check world-space support during the combat weight transfer, including the
// exact impact frame where a zero-dt update exposes the reaction to the renderer.
for (const action of ['strike', 'guard', 'rest', 'mark']) {
  const actor = createActor('warden')
  const foot = actor.root.getObjectByName('ankle1')
  const planted = foot.getWorldPosition(new Vector3())
  actor.play(action)
  let range = 0
  for (let step = 0; step < 150; step++) {
    actor.update(1 / 120, false)
    const at = foot.getWorldPosition(new Vector3())
    assert.ok(at.distanceTo(planted) < 0.012, action + ' support slipped')
    range = Math.max(range, Math.abs(actor.root.getObjectByName('chest').rotation.y))
  }
  if (action === 'strike') assert.ok(range > 0.5)
  if (action === 'rest') assert.equal(actor.root.getObjectByName('renewal').visible, false)
  const chest = actor.root.getObjectByName('chest')
  const before = chest.rotation.x
  actor.play('hit')
  actor.update(0, false)
  assert.ok(chest.rotation.x < before - 0.15, 'impact pose delayed past contact')
  actor.dispose()
}
