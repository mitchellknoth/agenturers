import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { hunts } from '../regions.mjs'
import { strikeEffects } from './strikes.mjs'

const styles = ['sweep', 'flight', 'spell', 'brand']

test('overlapping effects carry the technique of each hit through to contact', (t) => {
  const fx = strikeEffects(new Scene())
  const camera = new PerspectiveCamera()
  const pilot = createActor('warden', 'Marshal')
  const foe = createActor('wraith', '', 'e-40')
  t.after(() => {
    pilot.dispose()
    foe.dispose()
  })
  foe.root.position.z = 4
  const contacts = new Map()
  // Staggered travel times let impacts arrive out of launch order.
  const launch = ['spell', 'flight', 'brand', 'sweep']
  for (const [i, style] of launch.entries()) fx.start(pilot, foe, style, i + 1)
  for (let i = 0; i < 16; i++) {
    fx.update(
      0.08,
      () => true,
      (target, point, color, damage, style) => {
        assert.equal(target, foe)
        assert.ok(!contacts.has(damage))
        contacts.set(damage, style)
      },
      camera,
    )
  }
  assert.equal(contacts.size, 4)
  assert.deepEqual(
    launch.map((_, i) => contacts.get(i + 1)),
    launch,
  )
})

test('the shoulders turn, fold, rise or bow on the same hit clock and settle before the next reply', (t) => {
  t.mock.method(Math, 'random', () => 0.38)
  for (const { name, id, kind } of hunts) {
    const actors = [...styles, null].map(() => createActor(kind, name, id))
    try {
      const [sweep, arrow, spell, mark, idle] = actors
      const bone = (a, joint) => a.root.getObjectByName(joint)
      for (const [i, style] of styles.entries()) actors[i].play('hit', style)
      for (const a of actors) a.update(0)
      assert.ok(bone(sweep, 'chest').rotation.y > bone(arrow, 'chest').rotation.y + 0.25, name)
      for (const a of actors) a.update(0.125)
      assert.ok(bone(arrow, 'chest').rotation.x > bone(sweep, 'chest').rotation.x + 0.3, name)
      assert.ok(bone(spell, 'arm1').rotation.z > bone(mark, 'arm1').rotation.z + 0.25, name)
      assert.ok(bone(mark, 'head').rotation.x > bone(spell, 'head').rotation.x + 0.4, name)
      assert.ok(bone(mark, 'body').position.y < bone(spell, 'body').position.y - 0.09, name)
      for (const a of actors) a.update(0.235)
      for (const joint of ['body', 'chest', 'head', 'arm1', 'arm-1', 'mantle']) {
        const reference = bone(idle, joint)
        for (const a of actors.slice(0, 4)) {
          const other = bone(a, joint)
          assert.deepEqual(
            other.position.toArray(),
            reference.position.toArray(),
            name + ' ' + joint,
          )
          assert.deepEqual(
            other.quaternion.toArray(),
            reference.quaternion.toArray(),
            name + ' ' + joint,
          )
          assert.deepEqual(other.scale.toArray(), reference.scale.toArray(), name + ' ' + joint)
        }
      }
    } finally {
      for (const a of actors) a.dispose()
    }
  }
})

test('the long hem and spirit tails stay above the floor through each hit and answering turn', (t) => {
  t.mock.method(Math, 'random', () => 0.5)
  const p = new Vector3()
  for (const { id, name, kind } of hunts.filter((h) => h.kind !== 'golem')) {
    const actor = createActor(kind, name, id)
    try {
      const panels = []
      const root = actor.root
      const joints = kind === 'wraith' ? ['chest', 'spiritWake'] : ['mantle']
      for (const joint of joints) {
        const before = panels.length
        for (const mesh of root.getObjectByName(joint).children) {
          if (mesh.isMesh) panels.push(mesh)
        }
        assert.ok(panels.length > before, name + ' ' + joint)
      }
      const boots = kind === 'king' ? ['ankle-1', 'ankle1'].map((k) => root.getObjectByName(k)) : []
      actor.update(0)
      const anchors = boots.map((m) => m.getWorldPosition(new Vector3()))
      for (const style of styles) {
        actor.play('hit', style)
        for (let i = 0; i < 76; i++) {
          if (i === 20) actor.play('strike')
          actor.update(i ? 1 / 60 : 0)
          root.updateMatrixWorld(true)
          for (const mesh of panels) {
            const points = mesh.geometry.attributes.position
            let floor = Infinity
            for (let j = 0; j < points.count; j++)
              floor = Math.min(
                floor,
                p.fromBufferAttribute(points, j).applyMatrix4(mesh.matrixWorld).y,
              )
            assert.ok(floor >= -0.001, name + ' ' + style + ' ' + i + ' hem at ' + floor)
          }
          if (i < 20)
            for (const [k, boot] of boots.entries())
              assert.ok(
                boot.getWorldPosition(p).distanceTo(anchors[k]) < 0.001,
                name + ' planted foot',
              )
        }
      }
    } finally {
      actor.dispose()
    }
  }
})
