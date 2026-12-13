import * as T from 'three'
import { isSigil } from './sigils.mjs'

const sides = [-1, 1]
const gold = [0x642837, 0xf59a39, 0xfff6bd]
const silver = [0x253076, 0x7098f8, 0xeaffff]
const leaf = [0x064f56, 0x13c891, 0xc0ff95]

// Bake the shaded folds, bevels and inlays into a single relief per moving part.
function relief(parent, material) {
  const points = [],
    colors = [],
    indices = []
  const pigment = new T.Color()
  function vertex(x, y, z, color, alpha = 1) {
    pigment.setHex(color)
    colors.push(pigment.r, pigment.g, pigment.b, alpha)
    return points.push(x, y, z) / 3 - 1
  }
  // A quadratic spine, with a dark cut edge and a lit ridge offset to one side.
  function sweep(a, b, c, z, width, palette, taper = 1, angle = 0, origin = 0) {
    const ca = Math.cos(angle),
      sa = Math.sin(angle)
    const [dark, body, light] = palette
    const section = [
      [-1, 0, dark],
      [-0.68, 0.48, body],
      [0.1, 0.83, light],
      [0.12, 0.82, body],
      [0.84, 0.15, dark],
      [1, 0, dark],
    ]
    for (let i = 0; i <= 16; i++) {
      const t = i / 16,
        u = 1 - t
      const x = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0]
      const y = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]
      const dx = u * (b[0] - a[0]) + t * (c[0] - b[0])
      const dy = u * (b[1] - a[1]) + t * (c[1] - b[1])
      const w = width * (1 - taper + taper * Math.sin(Math.PI * t) ** 0.76)
      const k = w / Math.hypot(dx, dy)
      for (const [r, h, color] of section) {
        const X = x + dy * k * r,
          Y = y - dx * k * r
        const j = vertex(ca * X - sa * Y, origin + sa * X + ca * Y, z + w * h, color)
        const prev = j - section.length
        if (i && r !== -1) indices.push(prev - 1, prev, j, prev - 1, j, j - 1)
      }
    }
  }
  function gem(x, y, z, w, h, palette, n = 4) {
    const [dark, body, light] = palette
    const center = vertex(x - w * 0.18, y + h * 0.23, z + w * 0.38, light)
    for (let i = 0; i <= n; i++) {
      const a = (i * 2 * Math.PI) / n
      const j = vertex(
        x + w * Math.sin(a),
        y + h * Math.cos(a),
        z,
        i === 0 || i === n ? light : i <= n / 2 ? dark : body,
      )
      if (i) indices.push(center, j - 1, j)
    }
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
    geometry.setIndex(indices)
    const mesh = new T.Mesh(geometry, material)
    parent.add(mesh)
    return mesh
  }
  return { sweep, gem, vertex, indices, finish }
}

function ember(base, heart) {
  for (const s of sides) {
    base.sweep([0, -0.46], [s * 0.36, -0.27], [s * 0.39, 0.13], 0, 0.079, gold, 0.85)
    base.sweep(
      [0, -0.36],
      [s * 0.24, -0.27],
      [s * 0.31, -0.07],
      -0.033,
      0.072,
      [0x571c35, 0xc64229, 0xff9a37],
    )
    base.sweep([0, -0.35], [s * 0.19, -0.35], [s * 0.26, -0.19], 0.088, 0.019, gold)
    heart.sweep(
      [0, -0.22],
      [s * 0.3, -0.05],
      [s * 0.23, s > 0 ? 0.27 : 0.17],
      0.031,
      0.089,
      [0xb11e30, 0xff4913, 0xffbc30],
    )
  }
  base.gem(0, -0.401, 0.109, 0.048, 0.089, [0xb5261e, 0xff6726, 0xfff09b])
  heart.gem(-0.176, 0.282, 0.066, 0.021, 0.048, gold)
  heart.gem(0.196, 0.371, 0.069, 0.014, 0.033, gold)
  heart.sweep([0.02, -0.21], [-0.17, 0.07], [0.1, 0.5], 0.069, 0.137, [0xdc2732, 0xff8316, 0xffea68])
  heart.sweep([0, -0.22], [0.14, -0.04], [0.012, 0.24], 0.145, 0.082, [0xff6b08, 0xffdf42, 0xffffdc])
  base.sweep([-0.38, -0.09], [0, -0.36], [0.38, -0.09], 0.22, 0.048, gold, 0.83)
  base.gem(0, -0.25, 0.257, 0.064, 0.091, [0xbd2021, 0xff731d, 0xfff5ba])
}

function stone(base, heart) {
  const lapis = [0x111a51, 0x3352cd, 0x8abaff]
  base.gem(0, 0.049, -0.21, 0.41, 0.377, lapis, 8)
  for (const s of sides) {
    base.sweep([0, 0.42], [s * 0.2, 0.28], [s * 0.46, 0.29], 0.036, 0.065, silver, 0.62)
    base.sweep([s * 0.444, 0.31], [s * 0.4, -0.23], [0, -0.48], 0.012, 0.041, silver, 0.34)
    for (let i = 0; i < 3; i++) {
      const y = 0.24 - i * 0.139
      base.sweep(
        [s * (0.398 - 0.039 * i), y],
        [s * 0.23, y - 0.13],
        [s * 0.079, y - 0.112],
        0.055,
        0.058,
        i === 1 ? silver : lapis,
        0.68,
      )
    }
    base.sweep(
      [0, -0.39],
      [s * 0.18, -0.25],
      [s * 0.25, -0.12],
      0.08,
      0.019,
      [0x3381fd, 0x77eaff, 0xffffff],
    )
  }
  base.gem(0, -0.38, 0.094, 0.041, 0.068, silver)
  base.gem(0, 0.025, 0.087, 0.179, 0.383, silver)
  base.gem(0, 0.025, 0.115, 0.155, 0.342, lapis)
  heart.gem(0, 0.025, 0.164, 0.103, 0.254, [0x1556f2, 0x4ceaff, 0xf7ffff])
  heart.gem(0, 0.05, 0.212, 0.032, 0.112, silver)
}

function bloom(base, heart) {
  for (const s of sides) {
    base.sweep([0, -0.49], [s * 0.36, -0.24], [s * 0.32, 0.26], 0, 0.035, gold, 0.52)
    for (let i = 0; i < 3; i++) {
      const x = 0.058 + 0.099 * i,
        y = -0.409 + 0.132 * i
      base.sweep(
        [s * x, y],
        [s * (x + 0.144), y + 0.022],
        [s * (x + 0.214), y + 0.194],
        0.016,
        0.05,
        leaf,
      )
    }
  }
  base.sweep([0, -0.47], [-0.047, -0.24], [0, 0.088], -0.023, 0.026, gold, 0.44)
  base.gem(0, -0.324, 0.04, 0.059, 0.119, leaf)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    heart.sweep(
      [0, 0],
      [0.066, 0.185],
      [0, i % 2 ? 0.299 : 0.368],
      i % 2 ? 0.033 : 0.08,
      0.089,
      i % 2 ? leaf : [0x04716e, 0x2fe2b8, 0xfaffc3],
      1,
      a,
      0.12,
    )
  }
  for (const s of sides) {
    base.gem(s * 0.318, 0.257, 0.035, 0.023, 0.04, gold)
    base.sweep([s * 0.025, -0.299], [s * 0.153, -0.241], [s * 0.196, -0.124], -0.013, 0.024, leaf)
  }
  heart.gem(0, 0.12, 0.158, 0.119, 0.119, gold, 8)
  heart.gem(0, 0.12, 0.21, 0.071, 0.075, [0x015c51, 0x39ffad, 0xffffef], 8)
}

const designs = { ember, stone, bloom }
const tints = { ember: 0xff832a, stone: 0x57baff, bloom: 0x59ffb8 }

function traces(root, type) {
  const tint = tints[type]
  const f = relief(
    root,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    }),
  )
  const center = f.vertex(0, 0, -0.3, tint, 0.54)
  for (let i = 0; i <= 48; i++) {
    const a = (i * Math.PI) / 24
    const j = f.vertex(0.69 * Math.sin(a), 0.69 * Math.cos(a), -0.3, tint, 0)
    if (i) f.indices.push(center, j - 1, j)
  }
  for (const s of sides) {
    for (let i = 0; i <= 36; i++) {
      const t = i / 36,
        a = t * 1.99 + 0.18,
        r = 0.59 - 0.097 * t
      const x = s * Math.sin(a),
        y = s * Math.cos(a)
      const w = 0.017 * Math.sin(t * Math.PI)
      const j = f.vertex(x * r, y * r, 0, 0xfffee1, t)
      f.vertex(x * (r + w), y * (r + w), 0, tint, t)
      if (i) f.indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
    }
    f.gem(0.413 * s, -0.278 * s, 0.01, 0.03, 0.059, [tint, 0xfff4ab, 0xffffff])
    f.gem(0.274 * s, -0.529 * s, 0.01, 0.015, 0.028, [tint, tint, 0xffffff])
  }
  return f.finish()
}

export function sigilApparition(scene) {
  let root, heart, halo, material, current
  function clear() {
    if (!root) return
    root.removeFromParent()
    root.traverse((obj) => obj.geometry?.dispose())
    material.dispose()
    halo.material.dispose()
    root = heart = halo = material = current = null
  }
  function pose(cue) {
    if (!cue || !isSigil(cue.type)) {
      if (root) root.visible = false
      return
    }
    const { type, x, y, z, size, time, power } = cue
    if (type !== current) {
      clear()
      root = new T.Group()
      heart = new T.Group()
      root.add(heart)
      material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
      const base = relief(root, material),
        motif = relief(heart, material)
      designs[type](base, motif)
      base.finish()
      motif.finish()
      halo = traces(root, type)
      scene.add(root)
      current = type
    }
    root.visible = true
    root.position.set(x, y, z)
    root.scale.setScalar(size)
    root.rotation.y = 0.13 * Math.sin(time * 1.75)
    const pulse = Math.sin(time * 3.2)
    if (type === 'ember') {
      heart.rotation.z = 0.091 * Math.sin(time * 4.1)
      heart.scale.y = 0.93 + 0.052 * pulse + 0.067 * power
    } else if (type === 'stone') {
      heart.rotation.y = 0.185 * Math.sin(time * 2.1)
      heart.position.x = -0.17 * Math.sin(heart.rotation.y)
      heart.position.y = 0.012 * pulse
    } else {
      heart.rotation.z = 0.18 * Math.sin(time * 1.54)
      heart.scale.setScalar(0.92 + 0.033 * pulse + 0.06 * power)
    }
    halo.rotation.z = time * 0.66
    halo.material.opacity = 0.52 + 0.48 * power
    material.color.setScalar(0.94 + 0.26 * power)
  }
  return { pose, clear }
}
