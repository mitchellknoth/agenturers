import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Matrix4, Mesh, Triangle } from 'three'
import { createActor } from '../actors.mjs'
import { forge } from './forge.mjs'
import { sleeve } from './vestments.mjs'
import { bareSleeve } from './armwear.mjs'
import { crosses, deformed } from './clearance-probe.mjs'

// All pieces rotate on the same upper arm. Inspect their actual triangles
// before batching so we can distinguish the lining, binding and bare skin.
test('short sleeves cover the shoulder without cutting the skin or lower armband', () => {
  for (const tile of [2, 3, 4, 10]) {
    for (const side of tile === 3 || tile === 4 ? [-1, 1] : [1]) {
      const arm = new Group()
      const builder = forge({ illustrated: true })
      const parts = []
      const shell = (...args) => {
        const geometry = builder.shell(...args)
        if (args[0] === arm) parts.push(deformed(new Mesh(geometry)))
        geometry.dispose()
      }
      bareSleeve({ shell }, arm, new Group(), side, tile, 0xe4af96)
      const [skin, cap, crown, hem, braid, turnback, ...bands] = parts
      const cloth = [...cap, ...crown, ...hem, ...braid]
      const where = 'tile ' + tile + ' side ' + side
      const identity = new Matrix4()
      assert.ok(cloth.some((f) => f.box.max.y > 0.05), where)
      for (const f of cloth) assert.ok(new Triangle(...f.vertices).getArea() > 1e-10, where)
      assert.ok(!crosses(cloth, skin, identity), where + ' skin breakthrough')
      assert.ok(crosses(turnback, skin, identity), where + ' detached lining')
      assert.ok(!crosses([...cloth, ...turnback], bands.flat(), identity), where + ' band overlap')
    }
  }
})

test('the fitted shoulders clear the head and both forearms during action', (t) => {
  t.mock.method(Math, 'random', () => 0.43)
  for (const [role, name] of [
    ['ranger', 'Pathfinder'],
    ['seer', 'Glasswing'],
    ['seer', 'Runekeeper'],
    ['ranger', 'Goldveil'],
  ]) {
    const actor = createActor(role, name)
    try {
      const joint = (key) => actor.root.getObjectByName(key)
      const meshes = (bone) => bone.children.filter((m) => m.isMesh)
      const targets = ['head', 'hand-1', 'hand1'].map((key) => {
        const bone = joint(key)
        return { bone, faces: meshes(bone).flatMap(deformed) }
      })
      const arms = [joint('arm1'), joint('arm-1')].filter((arm) => !arm.getObjectByName('sleeve'))
      const caps = arms.map((arm) => {
        // Include the full cap and any high trim in this upper-arm slice.
        const faces = meshes(arm).flatMap((m) =>
          deformed(m).filter((f) => f.box.min.y > -0.085),
        )
        const bounds = new Box3().setFromPoints(faces.flatMap((f) => f.vertices))
        assert.ok(bounds.max.y > 0.05, name)
        return { arm, faces, bounds }
      })
      assert.equal(caps.length, role === 'seer' ? 2 : 1)
      const moves = ['mark', 'strike', 'guard', 'rest']
      for (let frame = 0; frame < 186; frame++) {
        if (frame === 0) actor.poseForRoster()
        else {
          if (frame === 12) actor.root.rotation.y += 0.84
          if (frame % 39 === 30) actor.play(moves[Math.floor(frame / 39)])
          actor.update(1 / 30, frame < 30, frame < 30 ? 0.13 : 0, frame >= 30)
        }
        actor.root.updateMatrixWorld(true)
        for (const cap of caps) {
          for (const { bone, faces } of targets) {
            const transform = new Matrix4().copy(bone.matrixWorld).invert().multiply(cap.arm.matrixWorld)
            const box = cap.bounds.clone().applyMatrix4(transform)
            const nearby = faces.filter((f) => box.intersectsBox(f.box))
            if (!nearby.length) continue
            assert.ok(!crosses(cap.faces, nearby, transform), name + ' ' + bone.name + ' frame ' + frame)
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('the outer shoulder clears the sleeve and only the turned hem meets it', () => {
  for (const order of [1, 2]) {
    const builder = forge({ illustrated: true })
    const arm = new Group()
    const hand = new Group()
    const layers = []
    const shell = (...args) => {
      const geometry = builder.shell(...args)
      if (args[0] === arm) layers.push(deformed(new Mesh(geometry)))
      geometry.dispose()
    }
    sleeve({ ...builder, shell }, arm, hand, -1, {
      order, slim: order === 2, scout: order === 2, ink: 0x282834, skin: 0xfbddca,
    })
    const cloth = deformed(arm.getObjectByName('sleeve'))
    const hits = layers.map((layer) => crosses(cloth, layer, new Matrix4()))
    assert.equal(hits[0], false, 'sleeve breaks through panel ' + order)
    assert.equal(hits.filter(Boolean).length, 1, 'one seated return on panel ' + order)
    for (const bone of [arm, hand]) bone.traverse((mesh) => mesh.geometry?.dispose())
  }
})
