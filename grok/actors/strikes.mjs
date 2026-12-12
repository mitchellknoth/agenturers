import * as T from 'three'
import { strikePoint, wakeGeometry, traceWake } from './wake.mjs'
import { ribbon } from './effects.mjs'
import { timing } from './combat.mjs'

const TAU = Math.PI * 2
const up = new T.Vector3(0, 1, 0)
const forward = new T.Vector3(0, 0, 1)
const clamp = T.MathUtils.clamp

// One bounded collection per stage. Geometry and materials are reused across fights.
export function strikeEffects(scene) {
  const active = []
  const sphere = new T.IcosahedronGeometry(0.21, 0)
  const hoop = new T.TorusGeometry(0.31, 0.025, 5, 32)
  const arc = ribbon(0.87, 0.15, Math.PI * 1.18)
  const edge = ribbon(1.035, 0.025, Math.PI * 1.05)
  const shaft = new T.CylinderGeometry(0.027, 0.039, 0.93, 6).rotateX(Math.PI / 2)
  const barb = new T.ConeGeometry(0.1, 0.31, 4).rotateX(Math.PI / 2).translate(0, 0, 0.52)
  const diamond = new T.TorusGeometry(0.42, 0.033, 4, 4)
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
    } else if (style === 'sweep') {
      mesh(flight, arc, color)
      const lip = mesh(flight, edge, 0xfff3d5)
      lip.position.z = 0.025
    } else if (style === 'brand') {
      mesh(flight, diamond, color)
      mesh(flight, diamond, 0xffeed0).scale.setScalar(0.62)
      mesh(flight, sphere, color).scale.set(0.47, 0.47, 0.47)
      for (const [scale, turn] of [
        [1.8, 0],
        [1.35, Math.PI / 4],
      ]) {
        const stamp = mesh(bloom, diamond, color)
        stamp.scale.setScalar(scale)
        stamp.rotation.z = turn
      }
    } else if (style === 'spell') {
      mesh(flight, sphere, 0xffedff)
      for (let i = 0; i < 3; i++) {
        const orbit = mesh(flight, hoop, color)
        orbit.rotation.set(i * 1.02, 0, i * 0.74)
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const claw = mesh(flight, fang, i % 2 ? 0xffa45b : color)
        claw.position.set((i - 1.5) * 0.14, 0, -0.07 * i)
        claw.rotation.set(0.71, 0, (i - 1.5) * 0.18)
      }
    }
    for (let i = 0; i < 8; i++) {
      const shard = mesh(bloom, fang, i % 3 ? color : 0xffeccd)
      const angle = (i * TAU) / 8
      shard.rotation.z = angle - Math.PI / 2
      shard.position.set(Math.cos(angle) * 0.49, Math.sin(angle) * 0.49, 0)
      shard.scale.set(0.36, 0.39, 0.36)
    }
    if (style === 'spell') {
      const halo = mesh(bloom, hoop, 0xffe6ff)
      halo.rotation.x = 0.92
      halo.scale.setScalar(2.25)
    }
    const ring = mesh(bloom, hoop, color)
    ring.scale.setScalar(1.6)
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
        flight.rotateX(1.08)
        flight.rotateZ(-2.1 + 3.0 * p)
        flight.scale.setScalar(0.48 + 0.78 * lift)
      } else if (v.style === 'brand') {
        flight.quaternion.copy(camera.quaternion)
        flight.rotateZ(Math.PI / 4 + Math.PI * (1 - p) ** 2)
        flight.scale.setScalar(0.38 + 0.8 * p)
      } else if (v.style === 'spell') {
        flight.rotateOnAxis(up, 7 * p)
        flight.rotateZ(5 * p)
        flight.scale.setScalar(0.75 + 0.49 * lift)
      } else {
        flight.position.y -= 0.57 * lift
        flight.scale.setScalar(0.8 + 0.9 * lift)
      }
      if (p < 1) continue
      if (!v.hit) {
        v.hit = true
        impact(v.b, v.to, color, v.amount)
      }
      const fade = Math.max(0, (v.age - windup - travel) / 0.29)
      if (fade >= 1) {
        drop(i)
        continue
      }
      bloom.visible = true
      bloom.position.copy(v.to)
      bloom.quaternion.copy(camera.quaternion)
      bloom.scale.setScalar((0.35 + 1.2 * Math.sin(Math.PI * Math.sqrt(fade))) * (1 - fade))
      if (v.style === 'flight') bloom.scale.x *= 0.48
      if (v.style === 'sweep') {
        bloom.scale.x *= 1.5
        bloom.rotateZ(-0.45)
      }
      if (v.style === 'brand') bloom.rotateZ(Math.PI * 0.25 * (1 - fade))
      if (v.style === 'rend') {
        bloom.scale.y *= 1.5
        bloom.rotateZ(0.27)
      }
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
