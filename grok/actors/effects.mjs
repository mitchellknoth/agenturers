import * as T from 'three'
import { joint } from './forge.mjs'

export function ribbon(radius, width, sweep) {
  const points = []
  const steps = 28
  function edge(i, side) {
    const t = i / steps,
      a = t * sweep
    const r = radius + side * width * Math.sin(t * Math.PI)
    return [Math.cos(a) * r, Math.sin(a) * r, 0.1 * t]
  }
  for (let i = 0; i < steps; i++)
    points.push(
      ...edge(i, 0),
      ...edge(i, 1),
      ...edge(i + 1, 1),
      ...edge(i, 0),
      ...edge(i + 1, 1),
      ...edge(i + 1, 0),
    )
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  return geo
}

export function buildEffects(body, color) {
  const glow = new T.MeshBasicMaterial({
    color,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  const white = new T.MeshBasicMaterial({ color: 0xfff1d4, side: T.DoubleSide })
  const veil = new T.MeshBasicMaterial({
    color,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  })
  function mesh(group, geo, mat) {
    const m = new T.Mesh(geo, mat)
    group.add(m)
    return m
  }
  const slash = joint(body, 'slash', 0, 1.15, 0.28)
  mesh(slash, ribbon(1.05, 0.16, 2.35), glow)
  mesh(slash, ribbon(1.235, 0.025, 2.15), white)
  const nock = joint(body.getObjectByName('hand1'), 'nock', 0.04, -0.26, 0.06)
  mesh(nock, new T.CylinderGeometry(0.014, 0.018, 0.64, 5), white).rotation.x = Math.PI / 2
  const tip = mesh(nock, new T.ConeGeometry(0.042, 0.13, 4), glow)
  tip.rotation.x = Math.PI / 2
  tip.position.z = 0.35
  const ward = joint(body, 'ward', 0, 1, 0.51)
  mesh(ward, new T.CircleGeometry(0.78, 6), veil)
  mesh(ward, new T.TorusGeometry(0.78, 0.023, 4, 6), glow)
  mesh(ward, new T.TorusGeometry(0.63, 0.015, 4, 6), glow).rotation.z = Math.PI / 6
  const seal = joint(body, 'seal', 0, 1.62, 0.47)
  mesh(seal, new T.TorusGeometry(0.5, 0.018, 4, 48), glow)
  mesh(seal, new T.TorusGeometry(0.44, 0.018, 4, 3), glow)
  mesh(seal, new T.TorusGeometry(0.44, 0.014, 4, 3), white).rotation.z = Math.PI
  const ascent = joint(body, 'ascent')
  for (let i = 0; i < 3; i++) {
    const arc = mesh(ascent, ribbon(0.52 + i * 0.11, 0.042, Math.PI * 1.65), glow)
    arc.position.y = 0.22 + i * 0.44
    arc.rotation.set(Math.PI * 0.42, 0, i * 1.9)
  }
  const sparks = joint(body, 'sparks', 0, 1.31, 0.36)
  for (let i = 0; i < 7; i++) {
    const shard = mesh(sparks, new T.OctahedronGeometry(1), i % 3 ? glow : white)
    const a = (i * Math.PI * 2) / 7
    shard.rotation.z = a
    shard.position.set(-Math.sin(a) * 0.51, Math.cos(a) * 0.51, 0.05 * (i % 3))
    shard.scale.set(0.018, 0.12, 0.025)
  }
  for (const fx of [slash, nock, ward, seal, ascent, sparks]) fx.visible = false
}
