import * as T from 'three'
import { paintCanopy } from './canopy-paint.mjs'

export function canopyMap() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.scale(0.5, 1)
  paintCanopy(ctx)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export function canopyGeometry() {
  const positions = [],
    normals = [],
    colors = [],
    uv = [],
    indices = []
  const shadow = new T.Color(0x797385),
    middle = new T.Color(0xe0dcd0),
    sun = new T.Color(0xfff0da)
  const color = new T.Color(),
    normal = new T.Vector3()
  const tau = 2 * Math.PI
  function vertex(x, y, z, nx, ny, nz, u, v, light, bark = false) {
    const index = positions.length / 3
    positions.push(0.94 * x, y, 0.94 * z)
    normal.set(nx, ny, nz).normalize()
    normals.push(...normal.toArray())
    color
      .copy(shadow)
      .lerp(middle, Math.min(1, light * 1.7))
      .lerp(sun, Math.max(0, (light - 0.56) * 2.2))
    if (bark) colors.push(0.25 + 0.11 * light, 0.15 + 0.08 * light, 0.12 + 0.06 * light)
    else colors.push(color.r, color.g, color.b)
    uv.push(u, v)
    return index
  }
  for (let k = 0; k < 5; k++) {
    const bearing = k * 2.4
    const cx = k ? 0.62 * Math.cos(bearing) : 0,
      cz = k ? 0.55 * Math.sin(bearing) : 0
    const cy = k ? -0.03 + 0.2 * Math.sin(k * 2.1 + 0.3) : 0.21
    const width = k ? 0.32 + 0.07 * Math.sin(k) : 0.44
    const height = k ? 0.3 + 0.055 * Math.cos(k) : 0.43
    // Fork from the planted limb to the underside of the outer crown.
    // Each ring follows a narrowing, bent axis inside the same instance.
    if (k) {
      const ring = positions.length / 3
      for (let j = 0; j <= 3; j++) {
        const t = j / 3,
          r = 0.043 * (1 - 0.82 * t)
        for (let i = 0; i < 5; i++) {
          const a = (tau * i) / 5
          vertex(
            cx * t + Math.cos(a) * r,
            cy * t - 0.17 * Math.sin(Math.PI * t) + 0.48 * r * Math.sin(a),
            cz * t + 0.055 * Math.sin(Math.PI * t + k) * Math.sin(Math.PI * t) + Math.sin(a) * r,
            Math.cos(a),
            0.22,
            Math.sin(a),
            0.43,
            0.34,
            t,
            true,
          )
          if (j < 3) {
            const l = ring + j * 5 + i,
              next = ring + j * 5 + ((i + 1) % 5)
            indices.push(l, l + 5, next, next, l + 5, next + 5)
          }
        }
      }
    }
    const base = positions.length / 3,
      sides = 10,
      stride = sides + 1
    for (let row = 0; row <= 5; row++) {
      const lat = Math.PI * (row / 5 - 0.5)
      for (let j = 0; j <= sides; j++) {
        const a = (tau * j) / sides + 0.23 * (row % 2) + bearing
        const scallop = 1 + 0.1 * Math.sin(3 * a + k) + 0.055 * Math.cos(5 * a)
        const dx = Math.cos(a) * Math.cos(lat),
          dz = Math.sin(a) * Math.cos(lat)
        const y = cy + height * (Math.sin(lat) + 0.085 * Math.cos(lat) * Math.sin(3 * a))
        vertex(
          cx + width * dx * scallop,
          y,
          cz + width * dz * scallop,
          dx,
          Math.sin(lat) * 1.45,
          dz,
          0.26 + (0.23 * j) / sides,
          0.03 + (0.94 * row) / 5,
          T.MathUtils.clamp(0.52 + 0.39 * Math.sin(lat) + 0.08 * dx + 0.07 * Math.sin(k * 3 + a), 0, 1),
        )
        if (row === 5 || j === sides) continue
        const l = base + row * stride + j,
          r = l + 1
        if (row) indices.push(l, l + stride, r)
        if (row < 4) indices.push(r, l + stride, r + stride)
      }
    }
    // Place each twig with its root inside this lobe. Face upwards on the
    // sunlit shoulder and outwards lower down so leaves read from the road.
    for (let j = 0; j < 15; j++) {
      const a = j * 2.4 + bearing,
        t = (j + 0.5) / 15,
        lat = -0.61 + 1.77 * t
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const r = width * Math.cos(lat) * (0.98 + 0.08 * Math.sin(3 * a + k))
      const x = cx + r * dx,
        z = cz + r * dz,
        y = cy + height * Math.sin(lat)
      const reach = 0.26 + 0.08 * Math.sin(4 * j + k)
      const first = positions.length / 3
      for (const [s, h] of [
        [-1, 0],
        [1, 0],
        [-1, 1],
        [1, 1],
      ]) {
        const tangent = s * reach * 0.9 + h * reach * 0.32
        vertex(
          x + dx * reach * (h - 0.25) + dz * tangent,
          y + (0.42 - h) * reach * (1.1 - 0.48 * t),
          z + dz * reach * (h - 0.25) - dx * tangent,
          dx,
          0.32 + t,
          dz,
          (j % 3 === 0 ? 0.75 : 0) + (s < 0 ? 0.004 : 0.246),
          h,
          0.42 + 0.4 * t + 0.09 * Math.sin(a),
        )
      }
      indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3)
    }
  }
  const g = new T.BufferGeometry()
  for (const [name, data, size] of [
    ['position', positions, 3],
    ['normal', normals, 3],
    ['color', colors, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, size))
  g.setIndex(indices)
  return g
}

// The spruce uses the same mask as the orchard canopy. Several fine
// sprays overlap each opaque bough, leaving daylight between levels.
export function spruceGeometry() {
  const positions = [],
    colors = [],
    uv = [],
    indices = []
  const tint = new T.Color()
  function vertex(x, y, z, color, u = 0.43, v = 0.5) {
    positions.push(x, y, z)
    tint.setHex(color)
    colors.push(tint.r, tint.g, tint.b)
    uv.push(u, v)
    return positions.length / 3 - 1
  }
  const tau = 2 * Math.PI
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6,
      b = ((i + 1) * tau) / 6
    const root = vertex(0.035 * Math.cos(a), -0.05, 0.035 * Math.sin(a), 0x5c4941)
    vertex(0.035 * Math.cos(b), -0.05, 0.035 * Math.sin(b), 0x625550)
    vertex(0.018, 0.99, 0, 0x968266)
    indices.push(root, root + 1, root + 2)
  }
  for (let i = 0; i < 25; i++) {
    const tier = Math.floor(i / 5)
    const t = (tier + 0.14 * Math.sin(i * 1.7)) / 5,
      a = ((i % 5) * tau) / 5 + tier * 1.7,
      dx = Math.cos(a),
      dz = Math.sin(a)
    const r = (0.21 + 0.045 * Math.sin(i * 4)) * (1 - t) + 0.018
    const y = 0.24 + 0.86 * t + 0.014 * Math.sin(a)
    const point = (radius, side, up, c, u, v) =>
      vertex(dx * radius - dz * side, y + up, dz * radius + dx * side, c, u, v)
    // A high spine and two drooping edges give a bough depth even
    // when viewed across its plane. The tip turns gently toward the sun.
    const base = positions.length / 3
    for (let row = 0; row <= 2; row++) {
      const t = row / 2
      const half = r * (0.24 + 0.48 * Math.sin(Math.PI * t * 0.77))
      for (const side of [-1, 0, 1]) {
        const arch = r * (0.27 - 0.85 * t + 0.35 * t * t)
        point(
          t * r * 1.14,
          side * half + 0.09 * r * t * t,
          arch + (1 - Math.abs(side)) * 0.2 * r - Math.abs(side) * 0.2 * r,
          [0x626a54, 0x87a38b, 0xb9c9ac][row],
          0.625 + side * 0.122,
          0.014 + 0.971 * t,
        )
      }
      if (row < 2)
        for (let col = 0; col < 2; col++) {
          const l = base + row * 3 + col
          indices.push(l, l + 3, l + 1, l + 1, l + 3, l + 4)
        }
    }
  }
  const g = new T.BufferGeometry()
  for (const [name, data, size] of [
    ['position', positions, 3],
    ['color', colors, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, size))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
