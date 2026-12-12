// The solid lobes and the cutout sprigs share one instanced material. The
// right half supplies a painted leaf bed for the continuous crown surface.
import * as T from 'three'

export function canopyMap() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  // Veiled groups of leaves describe the broad planes between sprigs.
  // Hash the atlas cells independently of world placement.
  ctx.save()
  ctx.beginPath()
  ctx.rect(128, 0, 128, 128)
  ctx.clip()
  ctx.fillStyle = '#d8d8b8'
  ctx.fillRect(128, 0, 128, 128)
  const noise = (i) => {
    const value = Math.sin(i * 127.1 + 31.7) * 43758.5453
    return value - Math.floor(value)
  }
  for (let i = 0; i < 225; i++) {
    const x = 124 + noise(i + 1) * 142,
      y = -8 + noise(i + 151) * 144
    const length = 6 + noise(i + 301) * 15
    const angle = 0.24 + 0.78 * Math.sin(y * 0.071) + 1.24 * (noise(i + 451) - 0.5)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.fillStyle = ['#858f89', '#a1a592', '#f2dfb2', '#fff2cf', '#b3bd9c'][i % 5]
    ctx.beginPath()
    ctx.moveTo(-length * 0.6, 0)
    ctx.quadraticCurveTo(-length * 0.12, -length * 0.48, length * 0.6, -length * 0.14)
    ctx.quadraticCurveTo(length * 0.18, length * 0.25, -length * 0.6, 0)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = '#a3a59c'
  ctx.beginPath()
  ctx.moveTo(9, 114)
  ctx.bezierCurveTo(34, 88, 52, 44, 87, 13)
  ctx.stroke()
  // A bent twig holds alternating pairs, with the smallest at the tip.
  for (let i = 0; i < 9; i++) {
    const t = i / 9
    const x = 13 + 69 * t,
      y = 108 - 91 * t
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(side < 0 ? -1.92 + 0.14 * Math.sin(i) : -0.01 - 0.2 * t)
      const reach = (32 - 15 * t) * (1 + 0.14 * Math.sin(4 * i + side))
      ctx.fillStyle = ['#f5f0cb', '#d0d6ae', '#f3e4ce', '#c4cdab'][(i + side + 1) % 4]
      ctx.beginPath()
      ctx.moveTo(-1, 1)
      ctx.bezierCurveTo(reach * 0.25, -reach * 0.4, reach * 0.69, -reach * 0.42, reach, -reach * 0.21)
      ctx.bezierCurveTo(reach * 0.72, reach * 0.09, reach * 0.28, reach * 0.28, -1, 1)
      ctx.fill()
      ctx.restore()
    }
  }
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
    middle = new T.Color(0xc8ceb0),
    sun = new T.Color(0xffedc5)
  const color = new T.Color(),
    normal = new T.Vector3()
  const tau = 2 * Math.PI
  function vertex(x, y, z, nx, ny, nz, u, v, light) {
    const index = positions.length / 3
    positions.push(x, y, z)
    normal.set(nx, ny, nz).normalize()
    normals.push(...normal.toArray())
    color
      .copy(shadow)
      .lerp(middle, Math.min(1, light * 1.7))
      .lerp(sun, Math.max(0, (light - 0.56) * 2.2))
    colors.push(color.r, color.g, color.b)
    uv.push(u, v)
    return index
  }
  for (let k = 0; k < 7; k++) {
    const bearing = k * 2.4
    const cx = k ? 0.53 * Math.cos(bearing) : 0,
      cz = k ? 0.48 * Math.sin(bearing) : 0
    const cy = k ? -0.09 + 0.115 * Math.sin(k * 3.1 + 0.3) : 0.13
    const width = k ? 0.42 + 0.08 * Math.sin(k) : 0.63
    const height = k ? 0.265 + 0.063 * Math.cos(k) : 0.36
    const base = positions.length / 3, sides = 10, stride = sides + 1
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
          0.51 + 0.48 * j / sides,
          0.03 + 0.94 * row / 5,
          T.MathUtils.clamp(0.52 + 0.39 * Math.sin(lat) + 0.08 * dx + 0.07 * Math.sin(k * 3 + a), 0, 1),
        )
        if (row === 5 || j === sides) continue
        const l = base + row * stride + j, r = l + 1
        if (row) indices.push(l, l + stride, r)
        if (row < 4) indices.push(r, l + stride, r + stride)
      }
    }
    // Place each twig with its root inside this lobe. Face upwards on the
    // sunlit shoulder and outwards lower down so leaves read from the road.
    for (let j = 0; j < 17; j++) {
      const a = j * 2.4 + bearing,
        t = (j + 0.5) / 17,
        lat = -0.61 + 1.77 * t
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const r = width * Math.cos(lat) * (0.98 + 0.08 * Math.sin(3 * a + k))
      const x = cx + r * dx,
        z = cz + r * dz,
        y = cy + height * Math.sin(lat)
      const reach = 0.21 + 0.073 * Math.sin(4 * j + k)
      const first = positions.length / 3
      for (const [s, h] of [
        [-1, 0],
        [1, 0],
        [-1, 1],
        [1, 1],
      ]) {
        const tangent = s * reach * 0.76 + h * reach * 0.58
        vertex(
          x + dx * reach * (h - 0.25) + dz * tangent,
          y + (0.5 - h) * reach * (1.28 - 0.58 * t),
          z + dz * reach * (h - 0.25) - dx * tangent,
          dx,
          0.32 + t,
          dz,
          s < 0 ? 0 : 0.4,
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
  function vertex(x, y, z, color, u = 0.94, v = 0.5) {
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
  for (let i = 0; i < 27; i++) {
    const t = i / 27,
      a = i * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a)
    const r = (0.21 + 0.045 * Math.sin(i * 4)) * (1 - t) + 0.018
    const y = 0.23 + 0.79 * t
    const point = (radius, side, up, c, u, v) =>
      vertex(dx * radius - dz * side, y + up, dz * radius + dx * side, c, u, v)
    // Fold over a central woody axis, then subdivide its outside edge
    // with airy sprays sweeping alternately to either side.
    const base = point(0, 0, 0.047, 0x425a50)
    point(0.52 * r, -0.29 * r, -0.012, 0x586d62)
    point(0.67 * r, 0, 0.015, 0x779583)
    point(0.57 * r, 0.31 * r, -0.011, 0x617e6b)
    point(0.98 * r, 0, -0.035, 0x89a183)
    indices.push(
      base,
      base + 1,
      base + 2,
      base,
      base + 2,
      base + 3,
      base + 1,
      base + 4,
      base + 2,
      base + 2,
      base + 4,
      base + 3,
    )
    for (const side of [-1, 1]) {
      const root = point(0.36 * r, side * 0.18 * r, 0.003, 0x788f76, 0, 0)
      point(0.73 * r, side * 0.05 * r, 0.008, 0x809780, 0.4, 0)
      point(0.77 * r, side * 0.53 * r, -0.041, 0x8ea78c, 0, 1)
      point(1.1 * r, side * 0.34 * r, -0.064, 0xa5b494, 0.4, 1)
      indices.push(root, root + 2, root + 1, root + 1, root + 2, root + 3)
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
