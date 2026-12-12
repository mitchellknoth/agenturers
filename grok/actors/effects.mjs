import * as T from 'three'
import { brushGeometry } from './brush.mjs'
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
    color: 0x8deaff,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  })
  function mesh(group, geo, mat) {
    const m = new T.Mesh(geo, mat)
    group.add(m)
    return m
  }
  const slash = joint(body, 'slash', 0, 1.15, 0.28)
  const ink = new T.MeshBasicMaterial({
    color, vertexColors: true, transparent: true, side: T.DoubleSide,
    depthWrite: false, forceSinglePass: true, toneMapped: false,
  })
  const blade = mesh(slash, brushGeometry('sweep'), ink)
  blade.position.y = .37
  blade.scale.set(1.08, .9, 1)
  const nock = joint(body.getObjectByName('hand1'), 'nock', 0.04, -0.26, 0.06)
  mesh(nock, new T.CylinderGeometry(0.014, 0.018, 0.64, 5), white).rotation.x = Math.PI / 2
  const tip = mesh(nock, new T.ConeGeometry(0.042, 0.13, 4), glow)
  tip.rotation.x = Math.PI / 2
  tip.position.z = 0.35
  const ward = joint(body, 'ward', 0, 1, 0.51)
  // A convex shield still reads from the encounter camera's side angle.
  const shield = new T.LatheGeometry(
    [new T.Vector2(0.78, 0), new T.Vector2(0.55, 0.22), new T.Vector2(0.01, 0.37)],
    6,
  ).rotateX(Math.PI / 2)
  mesh(ward, shield, veil)
  const rim = new T.MeshBasicMaterial({ color: 0x98efff, side: T.DoubleSide })
  for (let i = 0; i < 3; i++) {
    const rib = mesh(ward, ribbon(0.54, 0.047, Math.PI * 1.04), rim)
    rib.rotation.set(0, Math.PI * 0.48, (i * Math.PI) / 3)
    rib.scale.set(0.68, 1.4, 1)
  }
  mesh(ward, new T.TorusGeometry(0.78, 0.023, 4, 6), glow)
  mesh(ward, new T.TorusGeometry(0.63, 0.015, 4, 6), glow).rotation.z = Math.PI / 6
  const seal = joint(body, 'seal', 0, 1.62, 0.47)
  const signature = mesh(seal, brushGeometry('brand'), ink)
  signature.scale.setScalar(.8)
  const renewal = joint(body, 'renewal')
  const mint = new T.MeshBasicMaterial({ color: 0x96ffbc, side: T.DoubleSide })
  const leaf = new T.OctahedronGeometry(1)
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7
    const petal = mesh(renewal, leaf, mint)
    petal.position.set(0.56 * Math.cos(a), 0.15 + (i % 3) * 0.18, 0.56 * Math.sin(a))
    petal.scale.set(0.067, 0.18, 0.027)
    petal.rotation.set(0.3, a, -0.48)
  }
  mesh(renewal, ribbon(0.51, 0.042, Math.PI * 1.8), mint).rotation.x = Math.PI / 2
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
  for (const fx of [slash, nock, ward, seal, renewal, ascent, sparks]) fx.visible = false
}
