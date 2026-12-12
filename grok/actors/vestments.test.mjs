import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { jacketSurface } from './fastenings.mjs'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

test('tailoring shares the portrait order and follows the field rig on all thirteen pilots', () => {
  for (const [i, { name, role }] of pilots.entries()) {
    const actor = createActor(role, name)
    const twin = createActor(role, name)
    try {
      for (const [name, parent] of [
        ['jacket', 'chest'],
        ['train', 'mantle'],
        ['panels', 'chest'],
        ['greave', 'knee-1'],
        ['greave', 'knee1'],
        ['bracer', 'hand-1'],
        ['bracer', 'hand1'],
      ]) {
        const mesh = actor.root.getObjectByName(parent).getObjectByName(name)
        const other = twin.root.getObjectByName(parent).getObjectByName(name)
        assert.ok(mesh?.isMesh, name)
        assert.equal(mesh.geometry, other.geometry)
        assert.equal(mesh.material, other.material)
        assert.equal(mesh.parent.name, parent)
        assert.deepEqual(mesh.material.uniforms.cell.value.toArray(), [i % 4, Math.floor(i / 4)])
        const { position, normal, uv } = mesh.geometry.attributes
        assert.equal(position.count, uv.count)
        for (const a of [position, normal, uv]) assert.ok(a.array.every(Number.isFinite))
        assert.ok(uv.array.every((v) => v >= 0 && v <= 1))
        if (name === 'train' || name === 'panels') {
          assert.notEqual(mesh.morphTargetInfluences, other.morphTargetInfluences)
          for (const bend of mesh.geometry.morphAttributes.position) {
            assert.equal(bend.count, position.count)
            let pins = 0
            for (let j = 0; j < position.count; j++) {
              if (uv.getY(j) !== 0) continue
              pins++
              assert.equal(bend.getX(j), 0)
              assert.equal(bend.getY(j), 0)
              assert.equal(bend.getZ(j), 0)
            }
            assert.ok(pins > 1)
            assert.ok(bend.array.some((v) => v !== 0))
          }
        }
      }
      actor.root.rotation.y = 1
      actor.play('strike')
      actor.update(0.08, true, 0.3)
      assert.notDeepEqual(
        actor.root.getObjectByName('train').morphTargetInfluences,
        twin.root.getObjectByName('train').morphTargetInfluences,
      )
    } finally {
      actor.dispose()
      twin.dispose()
    }
  }
})

test('the front hem lifts with each driving knee and settles independently of the other rig', () => {
  const a = createActor('ranger', 'Pathfinder')
  const other = createActor('ranger', 'Pathfinder')
  try {
    const pleats = a.root.getObjectByName('panels')
    const idle = other.root.getObjectByName('panels')
    const held = idle.morphTargetInfluences.slice()
    const [, , left, right] = pleats.geometry.morphAttributes.position
    const vertices = pleats.geometry.attributes.position
    const tips = [0, 0]
    for (let i = 0; i < vertices.count; i++) {
      if (vertices.getY(i) > -0.09 || vertices.getZ(i) < 0.12 || Math.abs(vertices.getX(i)) < 0.092)
        continue
      const negative = vertices.getX(i) < 0
      const near = negative ? left : right
      const far = negative ? right : left
      assert.ok(near.getZ(i) > 0 && near.getY(i) > 0)
      assert.equal(far.getZ(i), 0)
      tips[negative ? 0 : 1]++
    }
    assert.ok(tips.every((n) => n > 0))
    const drives = [false, false]
    for (let i = 0; i < 120; i++) {
      a.update(1 / 60, true, 0.2)
      const [, , l, r] = pleats.morphTargetInfluences
      if (l > r + 0.6) drives[0] = true
      if (r > l + 0.6) drives[1] = true
    }
    assert.deepEqual(drives, [true, true])
    for (let i = 0; i < 90; i++) a.update(1 / 60, false, 0)
    assert.ok(pleats.morphTargetInfluences.slice(2).every((w) => w < 0.12))
    assert.deepEqual(idle.morphTargetInfluences, held)
  } finally {
    a.dispose()
    other.dispose()
  }
})

test('the facing sits above the jacket with its print registered to the shirt', () => {
  const actor = createActor('warden', 'Marshal')
  try {
    const jacket = actor.root.getObjectByName('jacket').clone()
    jacket.updateMatrixWorld()
    const pin = new Raycaster(new Vector3(0.1, 0.46, 1), new Vector3(0, 0, -1))
    const [lapel, shirt] = pin.intersectObject(jacket).filter((hit) => hit.point.z > 0)
    assert.ok(lapel && shirt)
    assert.ok(lapel.uv.distanceTo(shirt.uv) < 0.003)
    const ease = lapel.point.z - shirt.point.z
    assert.ok(ease > 0.008 && ease < 0.03, 'fold follows the chest with clearance')
  } finally {
    actor.dispose()
  }
})

test('the print, neckline and fastener follow the curved front of each jacket', () => {
  const open = new Set([
    'Pathfinder',
    'Runekeeper',
    'Glasswing',
    'Thorn',
    'Astrolabe',
    'Goldveil',
    'Augur',
  ])
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    try {
      const jacket = actor.root.getObjectByName('jacket').clone()
      jacket.updateMatrixWorld()
      const place = jacketSurface(jacket.geometry)
      const pin = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
      for (const x of [-0.113, -0.051, 0, 0.067, 0.104]) {
        for (const y of [0.323, 0.399, 0.462, 0.498]) {
          pin.ray.origin.set(x, y, 1)
          const [hit] = pin.intersectObject(jacket)
          assert.ok(hit && hit.point.z > 0, name)
          const raised = new Vector3(...place(x, y, 0.006))
          assert.ok(
            raised.distanceTo(hit.point.clone().add(new Vector3(0, 0, 0.006))) < 0.00001,
            name,
          )
        }
      }
      const { opening, position } = jacket.geometry.attributes
      let neck = false
      for (let i = 0; i < position.count; i++) {
        if (Math.abs(position.getX(i)) > 0.019 || position.getZ(i) <= 0) continue
        const y = position.getY(i)
        if (y > 0.491 && y < 0.533 && opening.getX(i) > 0.78) neck = true
        if (y < 0.374) assert.equal(opening.getX(i), 0, name + ' jacket front')
      }
      assert.equal(neck, open.has(name), name + ' neckline')
    } finally {
      actor.dispose()
    }
  }
})

test('the shoulder mask meets the sleeved side and the roll ends at the glove', () => {
  for (const [i, { role, name }] of pilots.slice(0, 4).entries()) {
    const actor = createActor(role, name)
    try {
      const bone = (id) => actor.root.getObjectByName(id)
      const { position, opening } = bone('jacket').geometry.attributes
      for (const side of [-1, 1]) {
        const arm = bone('arm' + side)
        const bare = i === 3 || (i === 2 && side === 1)
        assert.equal(!!arm.getObjectByName('sleeve'), !bare, name)
        let cut = 0
        for (let n = 0; n < opening.count; n++) {
          // Only the outer shoulder meets a sleeve. A separate neckline
          // may open at the clavicle on the sleeved side.
          if (side * position.getX(n) > 0.118 && opening.getX(n) > 0.8) cut++
        }
        assert.equal(cut > 0, bare, name + ' shoulder')
        const forearm = arm.getObjectByName('bracer').geometry.attributes
        let exposed = 0
        for (let n = 0; n < forearm.position.count; n++) {
          if (forearm.opening.getX(n) > 0.8) {
            assert.ok(forearm.position.getY(n) < -0.022, 'elbow roll remains lined')
            assert.ok(forearm.position.getY(n) > -0.17, 'glove remains covered')
            exposed++
          }
        }
        assert.equal(exposed > 0, i < 2, name + ' rolled cuff')
      }
    } finally {
      actor.dispose()
    }
  }
})

test('both sash tails share the skirt draw and move below the knee with the fabric', () => {
  const actor = createActor('seer', 'Runekeeper')
  try {
    const skirt = actor.root.getObjectByName('panels')
    const { position, uv } = skirt.geometry.attributes
    const tails = [0, 0]
    const rest = new Vector3(),
      posed = new Vector3()
    actor.update(0.08, true, 0.28)
    actor.root.rotation.y = 0.82
    actor.update(0.07, true, 0.3)
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > -0.5) continue
      rest.fromBufferAttribute(position, i)
      skirt.getVertexPosition(i, posed)
      if (rest.distanceTo(posed) > 0.03) tails[uv.getX(i) < 0.38 ? 0 : 1]++
    }
    assert.ok(tails.every((count) => count > 3))
  } finally {
    actor.dispose()
  }
})

test('both short capes clear the jacket over the shoulder blades through the idle swing', () => {
  for (const [name, yaw] of [
    ['Marshal', 0.0924],
    ['Ironwright', -0.1386],
  ]) {
    const actor = createActor('warden', name)
    try {
      const back = actor.root.getObjectByName('chest')
      const mantle = back.getObjectByName('mantle')
      // Sample the limits of the breathing pitch, both idle and in the roster.
      for (const pitch of [-0.06, 0, 0.045, 0.1, 0.155]) {
        for (const angle of [0, yaw]) {
          mantle.rotation.set(pitch, angle, 0)
          actor.root.updateMatrixWorld(true)
          for (const x of [-0.02, 0.02]) {
            const origin = back.localToWorld(new Vector3(x, 0.445, -0.6))
            const ray = new Raycaster(
              origin,
              new Vector3(0, 0, 1).transformDirection(back.matrixWorld),
            )
            const firstSurface = (mesh) =>
              ray.intersectObject(back.getObjectByName(mesh))[0].distance
            const gap = firstSurface('jacket') - firstSurface('train')
            assert.ok(gap > 0.001, name + ' rear clearance ' + gap)
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('the two lead wardens have a covered seat with clearance at the inner thigh split', () => {
  const ray = new Raycaster()
  for (const name of ['Marshal', 'Ironwright']) {
    const actor = createActor('warden', name)
    try {
      // Exclude the moving thighs. The stationary seat must cover the
      // waist but should end above the split when the legs step apart.
      const body = actor.root.getObjectByName('body')
      const seat = body.children.filter((child) => child.isMesh)
      actor.root.updateMatrixWorld(true)
      function across(y) {
        const at = body.localToWorld(new Vector3(0, y, 1))
        ray.set(at, new Vector3(0, 0, -1))
        return ray.intersectObjects(seat, false)
      }
      assert.ok(across(0.98).length > 0, name + ' waist coverage')
      assert.equal(across(0.94).length, 0, name + ' inseam clearance')
    } finally {
      actor.dispose()
    }
  }
})

test('road mantle facings stay on the cape spring through stride, turn and battle', () => {
  for (const { name, role } of pilots.slice(0, 4)) {
    const actor = createActor(role, name)
    try {
      const mantle = actor.root.getObjectByName('mantle')
      const train = mantle.getObjectByName('train')
      const facings = mantle.children.filter((mesh) => mesh.isMesh && mesh !== train)
      assert.equal(facings.length, 1, name + ' batched facings')
      const [facing] = facings
      const { position } = facing.geometry.attributes
      const triangles = (facing.geometry.index?.count ?? position.count) / 3
      assert.ok(triangles < 1400, name + ' facing triangles')
      let tip = 0
      for (let i = 1; i < position.count; i++) {
        if (position.getY(i) < position.getY(tip)) tip = i
      }
      const rest = new Vector3().fromBufferAttribute(position, tip)
      actor.update(1 / 60, false)
      actor.root.rotation.y += 0.85
      actor.update(0.1, true)
      assert.ok(facing.getVertexPosition(tip, new Vector3()).distanceTo(rest) > 0.003, name)
      for (const action of ['strike', 'mark', 'guard', 'rest']) {
        actor.play(action)
        actor.update(0.12, false)
        assert.deepEqual(facing.morphTargetInfluences, train.morphTargetInfluences, name + ' ' + action)
      }
    } finally {
      actor.dispose()
    }
  }
})
