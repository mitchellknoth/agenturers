import * as T from 'three'
import { strikePoint, wakeGeometry, traceWake } from './wake.mjs'
import { brushGeometry } from './brush.mjs'
import { timing } from './combat.mjs'

const forward = new T.Vector3(0, 0, 1)
const clamp = T.MathUtils.clamp

// One bounded collection per stage. Geometry and materials are reused across fights.
export function strikeEffects(scene) {
  const active = []
  const shaft = new T.CylinderGeometry(0.027, 0.039, 0.93, 6).rotateX(Math.PI / 2)
  const barb = new T.ConeGeometry(0.1, 0.31, 4).rotateX(Math.PI / 2).translate(0, 0, 0.52)
  const fang = new T.ConeGeometry(0.12, 0.78, 4)
  const colors = new Map()
  function material(color) {
    if (!colors.has(color))
      colors.set(color, new T.MeshBasicMaterial({ color, side: T.DoubleSide, toneMapped: false }))
    return colors.get(color)
  }
  function mesh(parent, geo, color) {
    const m = new T.Mesh(geo, material(color))
    parent.add(m)
    return m
  }
  const inks = new Map()
  const strokes = new Map()
  function brush(parent, design, color) {
    if (!inks.has(color)) {
      const ink = new T.MeshBasicMaterial({
        color, vertexColors: true, transparent: true, depthWrite: false,
        side: T.DoubleSide, toneMapped: false, forceSinglePass: true,
      })
      inks.set(color, ink)
    }
    if (!strokes.has(design)) strokes.set(design, brushGeometry(design))
    const stroke = new T.Mesh(strokes.get(design), inks.get(color))
    parent.add(stroke)
    return stroke
  }
  function drop(i) {
    active[i].wake?.geometry.dispose()
    scene.remove(active[i].root)
    active.splice(i, 1)
  }
  function start(a, b, style, amount) {
    if (active.length >= 8) drop(0)
    const root = new T.Group(),
      flight = new T.Group(),
      bloom = new T.Group()
    const { color } = timing(style)
    root.add(flight, bloom)
    let wake
    if (style === 'sweep' || style === 'flight' || style === 'spell') {
      wake = mesh(root, wakeGeometry(), { sweep: 0xd99344, flight: 0x3baf9b, spell: 0x9b77ba }[style])
      // Vertices are in world space and advance every sample.
      wake.material.vertexColors = true
      wake.material.transparent = true
      wake.material.depthWrite = false
      wake.material.forceSinglePass = true
      wake.frustumCulled = false
      wake.visible = false
    }
    if (style === 'flight') {
      const wake = mesh(flight, fang, color)
      wake.rotation.x = -Math.PI / 2
      wake.scale.set(0.29, 1.6, 0.29)
      wake.position.z = -0.87
      mesh(flight, shaft, color)
      mesh(flight, barb, 0xfff1b5)
      for (const side of [-1, 1]) {
        const feather = mesh(flight, fang, color)
        feather.rotation.x = -1.05
        feather.rotation.z = side * 0.4
        feather.scale.set(0.45, 0.4, 0.35)
        feather.position.set(side * 0.047, 0, -0.4)
      }
    } else {
      brush(flight, style, color)
      if (style === 'brand' || style === 'spell') {
        const nib = brush(flight, style, style === 'brand' ? 0xffe6db : 0xf1ebff)
        nib.scale.set(.37, .52, .6)
        nib.position.set(.02, -.06, .04)
      }
    }
    // The leading splinter opens along the projected incoming blow. Keep
    // the empty spaces between fragments, especially over a pilot's face.
    brush(bloom, 'contact', color)
    if (style === 'brand') {
      const imprint = brush(bloom, 'brand', color)
      imprint.position.set(-.16, -.04, .03)
      imprint.scale.set(.77, .92, 1)
    }
    const glint = brush(bloom, 'contact', 0xffefd7)
    glint.scale.set(.44, .47, .5)
    glint.position.z = .025
    flight.visible = bloom.visible = false
    scene.add(root)
    active.push({
      a,
      b,
      root,
      flight,
      wake,
      bloom,
      style,
      amount,
      chest: b.root.getObjectByName('chest'),
      age: 0,
      hit: false,
      from: new T.Vector3(),
      to: new T.Vector3(),
      dir: new T.Vector3(),
      incoming: new T.Vector3(),
    })
  }
  function update(dt, valid, impact, camera) {
    for (let i = active.length - 1; i >= 0; i--) {
      const v = active[i]
      if (!valid(v.a) || !valid(v.b)) {
        drop(i)
        continue
      }
      const { windup, travel, color } = timing(v.style)
      v.age += dt
      // Aim at the posed sternum, including the staged size of a regional guardian.
      v.chest.getWorldPosition(v.to)
      v.to.y += 0.22 * v.b.root.scale.y
      if (v.age < windup) continue
      const p = clamp((v.age - windup) / travel, 0, 1)
      if (!v.launched) {
        const hand = v.a.root.getObjectByName(v.style === 'flight' ? 'grip1' : 'grip-1')
        hand.getWorldPosition(v.from)
        v.launched = true
      }
      const { flight, bloom } = v
      v.dir.subVectors(v.to, v.from)
      flight.visible = p < 1
      if (v.wake) {
        strikePoint(flight.position, v.from, v.to, v.style, p)
        traceWake(v.wake, v.from, v.to, v.style, (v.age - windup) / travel)
      } else flight.position.lerpVectors(v.from, v.to, p)
      flight.quaternion.setFromUnitVectors(forward, v.dir.normalize())
      const lift = Math.sin(Math.PI * p)
      if (v.style === 'flight') {
        flight.rotateX(-0.15 * Math.cos(Math.PI * p))
      } else if (v.style === 'sweep') {
        flight.quaternion.copy(camera.quaternion)
        flight.rotateZ(-0.76 + 0.96 * p)
        flight.scale.setScalar(0.55 + 0.70 * lift)
      } else if (v.style === 'brand' || v.style === 'spell') {
        flight.quaternion.copy(camera.quaternion)
        flight.rotateZ((v.style === 'brand' ? -0.64 : -1.05) + .9 * p)
        flight.scale.setScalar(0.46 + .62 * lift)
      } else {
        flight.position.y -= 0.57 * lift
        flight.quaternion.copy(camera.quaternion)
        flight.rotateZ(-.18 + .52 * p)
        flight.scale.setScalar(0.65 + .72 * lift)
      }
      // Mirror the blade in a reverse shot so its pointed tip leads the
      // flight from either side of the encounter camera.
      v.incoming.copy(v.dir).transformDirection(camera.matrixWorldInverse)
      if ((v.style === 'sweep' || v.style === 'rend') && v.incoming.x < 0) {
        flight.scale.x *= -1
      }
      if (p < 1) continue
      if (!v.hit) {
        v.hit = true
        impact(v.b, v.to, color, v.amount, v.style)
      }
      const fade = Math.max(0, (v.age - windup - travel) / 0.29)
      if (fade >= 1) {
        drop(i)
        continue
      }
      bloom.visible = true
      bloom.position.copy(v.to)
      bloom.quaternion.copy(camera.quaternion)
      bloom.rotateZ(Math.atan2(v.incoming.y, v.incoming.x))
      const open = Math.min(1, fade * 5)
      const length = .42 + .84 * Math.sin(open * Math.PI / 2) + .28 * fade
      // Damage is public even for a clipped counter. Scale with the blow
      // actually received; guarding a charged attack still reads as a block.
      const weight = v.style === 'rend' ? 1 + .25 * clamp((v.amount - 5) / 11, 0, 1) : 1
      bloom.scale.set(length * weight * (1 - fade * fade), (.36 + .64 * open) * (1 - fade), 1)

    }
  }
  return {
    start,
    available: () => active.length < 8,
    update,
    finishStatic(valid, show) {
      for (const v of active) if (!v.hit && valid(v.a) && valid(v.b)) show(v.b, v.amount)
      while (active.length) drop(active.length - 1)
    },
    clear() {
      while (active.length) drop(active.length - 1)
    },
    pending(a) {
      return active.some((v) => !v.hit && (v.a === a || v.b === a))
    },
  }
}
