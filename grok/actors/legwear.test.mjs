import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { forge } from './forge.mjs'
import { pilotLegwear } from './legwear.mjs'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

test('riding, field and dress boots keep distinct rises on the articulated shins', () => {
  function rises(name) {
    const pilot = pilots.find(p => p.name === name)
    const actor = createActor(pilot.role, name)
    try {
      return [-1, 1].map(side => {
        const shin = actor.root.getObjectByName('knee' + side)
        const shaft = shin.getObjectByName('greave').geometry
        shaft.computeBoundingBox()
        return shaft.boundingBox.max.y
      })
    } finally {
      actor.dispose()
    }
  }

  const riding = rises('Marshal')
  const work = rises('Ironwright')
  for (let i = 0; i < 2; i++) assert.ok(riding[i] - work[i] > 0.16)
  for (const [name, step] of [['Pathfinder', 0.035], ['Glasswing', 0.10], ['Runekeeper', 0.03]]) {
    const [left, right] = rises(name)
    assert.ok(right - left > step, name + ' staggered collar')
  }
})

test('both trouser legs round under the knee pivot when the shin bends away', () => {
  const ray = new Raycaster()
  const origin = new Vector3(), direction = new Vector3()
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      for (const side of [-1, 1]) {
        const hip = actor.root.getObjectByName('hip' + side)
        // Measure just the hip-owned surface exposed by knee flexion.
        const surfaces = hip.children.filter(child => child.isMesh)
        hip.updateWorldMatrix(true, true)
        const breadth = y => {
          origin.set(.2, y, .013).applyMatrix4(hip.matrixWorld)
          direction.set(-1, 0, 0).transformDirection(hip.matrixWorld)
          ray.set(origin, direction)
          const hit = ray.intersectObjects(surfaces, false)[0]
          return hit && hip.worldToLocal(hit.point).x
        }
        const joint = breadth(-.45), tip = breadth(-.486)
        assert.ok(joint > .036 && tip > .005 && tip < .66 * joint,
          name + ' taper under knee ' + side + ' ' + [joint, tip])
      }
    } finally {
      actor.dispose()
    }
  }
})

test('the lining stays inside both trouser legs at the hip crease', () => {
  // Capture each physical layer before the forge merges their triangles.
  // Both layers follow the same joint, so the fit is invariant in this frame.
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  const p = new Vector3()
  const direction = new Vector3()
  for (const [order, pilot] of pilots.entries()) {
    const slim = !['Marshal', 'Ironwright', 'Watchtower', 'Herald'].includes(pilot.name)
    for (const side of [-1, 1]) {
      const hip = new Group(), knee = new Group()
      const w = forge({ illustrated: true })
      const layers = []
      pilotLegwear({
        ...w,
        shell(parent, ...args) {
          const shell = w.shell(parent, ...args)
          if (parent === hip) layers.push(shell)
          return shell
        },
      }, hip, knee, side, { order, slim })
      const [lining, cloth] = layers
      const outer = new Mesh(cloth, material)
      const position = lining.attributes.position
      let samples = 0
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i)
        if (p.y < -0.08 || p.y > 0.04) continue
        // A radial ray from the hose must cross the outer cloth on its way out.
        // Nudge off the UV seam so the ray crosses a face instead of an edge.
        ray.set(p, direction.set(p.x + 0.013 * p.z, 0, p.z - 0.013 * p.x).normalize())
        const hit = ray.intersectObject(outer, false)[0]
        assert.ok(hit?.distance > 0.0001, pilot.name + ' exposed lining at ' + p.toArray())
        samples++
      }
      assert.ok(samples > 20)
    }
  }
  material.dispose()
})
