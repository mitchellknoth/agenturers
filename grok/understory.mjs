import * as T from 'three'
import { landmarks } from './regions.mjs'
const turn = Math.PI * 2
const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r]

// Folded leaves carry color from their dark axil to their sunward ridge. Opaque
// double-sided geometry keeps the fine silhouettes depth-tested without alpha sorting.
function plant(draw) {
  const positions = [],
    colors = []
  const tint = new T.Color()
  function triangle(a, b, c, ink) {
    positions.push(...a, ...b, ...c)
    tint.setHex(ink)
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b)
  }
  function leaf(root, left, ridge, right, tip, shade, light) {
    triangle(root, left, ridge, shade)
    triangle(left, tip, ridge, shade)
    triangle(root, ridge, right, light)
    triangle(ridge, tip, right, light)
  }
  draw(triangle, leaf)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

export function vegetationShapes() {
  const spruce = plant((triangle, leaf) => {
    for (let j = 0; j < 6; j++) {
      const a = (j * turn) / 6,
        b = ((j + 1) * turn) / 6
      triangle(polar(a, 0.037, -0.035), polar(b, 0.037, -0.035), [0, 0.98, 0], 0x594b40)
    }
    for (let j = 0; j < 38; j++) {
      const t = j / 38,
        a = j * 2.4,
        y = 0.2 + t * 0.77,
        r = (1 - t) * (0.21 + 0.048 * Math.sin(j * 5)) + 0.023
      const root = polar(a, 0, y + 0.1)
      leaf(
        root,
        polar(a - 0.36, r * 0.76, y - 0.027),
        polar(a, r * 0.59, y + 0.038),
        polar(a + 0.39, r * 0.83, y - 0.04),
        polar(a + 0.05, r, y - 0.07),
        j % 3 ? 0x3d6059 : 0x517069,
        0x699080,
      )
      // Forked sprays give the branch tips air between tiers.
      for (const side of [-1, 1])
        triangle(
          polar(a, r * 0.35, y + 0.06),
          polar(a + side * 0.18, r * 0.79, y),
          polar(a + side * 0.49, r * 0.92, y - 0.105),
          0x57756a,
        )
    }
  })
  const sedge = plant((triangle, leaf) => {
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4,
        h = 0.43 + 0.45 * (0.5 + 0.5 * Math.sin(j * 3.6)),
        r = 0.25 + 0.18 * Math.cos(j)
      leaf(
        [0, -0.06, 0],
        polar(a - 0.28, r * 0.46, h * 0.47),
        polar(a, r * 0.49, h * 0.54),
        polar(a + 0.28, r * 0.46, h * 0.47),
        polar(a, r, h),
        0x91a888,
        0xd0d7a8,
      )
    }
    for (let j = 0; j < 3; j++) {
      const a = j * 2.1,
        r = 0.12 + j * 0.055,
        h = 0.78 + j * 0.1
      triangle([0, -0.04, 0], polar(a + 0.19, r, h), polar(a, r, h), 0xc6b77d)
      leaf(
        polar(a, r, h - 0.16),
        polar(a - 0.21, r + 0.018, h - 0.08),
        polar(a, r + 0.035, h - 0.07),
        polar(a + 0.2, r + 0.015, h - 0.08),
        polar(a, r + 0.035, h + 0.065),
        0xa98a52,
        0xe5d092,
      )
    }
  })
  const fern = plant((triangle) => {
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4,
        r = 0.46 + 0.12 * Math.sin(j),
        h = 0.28 + 0.14 * Math.cos(j)
      const stem = (t) => polar(a, r * t, h * Math.sin(t * 2.15) - 0.035)
      triangle(stem(0), polar(a - 0.055, r * 0.66, h * 0.98), stem(1.12), 0xc8cda0)
      for (let k = 1; k <= 5; k++) {
        const t = k / 6,
          reach = 0.42 * (1 - 0.65 * t)
        for (const s of [-1, 1])
          triangle(
            stem(t - 0.12),
            polar(a + s * reach, r * (t + 0.18), stem(t)[1] + 0.065),
            stem(t + 0.065),
            s === 1 ? 0xb6d2aa : 0x799e85,
          )
      }
    }
  })
  const rosette = plant((triangle, leaf) => {
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4,
        r = 0.31 + 0.12 * Math.cos(j),
        h = 0.18 + 0.22 * Math.sin(j) ** 2
      leaf(
        [0, -0.045, 0],
        polar(a - 0.42, r * 0.65, h * 0.72),
        polar(a, r * 0.67, h * 0.97),
        polar(a + 0.42, r * 0.65, h * 0.72),
        polar(a, r, h * 0.89),
        0x819b98,
        0xc3cebc,
      )
    }
  })
  // Each bough is a closed scalloped mound. A cool underside, mossy middle
  // and warm crest describe the volume even when individual leaves are subpixel.
  const crown = plant((triangle, leaf) => {
    const sides = 13
    const rings = [[0.08, -0.48], [0.64, -0.38], [0.96, -0.07],
      [0.84, 0.26], [0.49, 0.49], [0, 0.55]]
    const shades = [0xb0a5b5, 0xc1bcc0, 0xd9d7c4, 0xe6e9bd, 0xfff1cf]
    const point = (ring, i) => {
      const a = (i % sides) * turn / sides
      const [r, y] = rings[ring]
      const scallop = Math.sin(a * 5 + ring * 0.4)
      return polar(a + 0.09 * ring, r * (1 + scallop * 0.1), y + r * scallop * 0.105)
    }
    for (let i = 0; i < sides; i++) {
      for (let j = 0; j < rings.length - 1; j++) {
        const a = point(j, i), b = point(j, i + 1)
        const c = point(j + 1, i), d = point(j + 1, i + 1)
        triangle(a, b, c, shades[j])
        if (j < rings.length - 2) triangle(b, d, c, shades[j])
      }
      triangle(point(0, i + 1), point(0, i), [0, -0.48, 0], shades[0])
    }
    // Follow the skin of the mound. Neighboring leaflets share a twig
    // direction but drift in size, so clusters break up the large planes.
    for (let i = 0; i < 76; i++) {
      const a = i * 2.4, t = (i + 0.5) / 76
      const ring = 1 + Math.floor(3.99 * t), blend = 3.99 * t % 1
      const [r0, y0] = rings[ring], [r1, y1] = rings[ring + 1]
      const r = r0 + (r1 - r0) * blend + 0.035
      const y = y0 + (y1 - y0) * blend
      for (let j = 0; j < 2; j++) {
        const b = a + j * 0.16, tip = 0.13 + 0.07 * Math.sin(i * 3 + j)
        leaf(polar(b, r - 0.12, y + 0.035), polar(b - 0.105, r, y + 0.04),
          polar(b, r + 0.025, y + 0.08), polar(b + 0.09, r, y + 0.04),
          polar(b + 0.12, r + tip, y - 0.08), 0xd8d6c0, i % 4 ? 0xf4efdb : 0xffefd1)
      }
    }
  })
  // Bias facet normals toward the rounded bough, including the tiny blades.
  // This keeps a soft painted light gradient across each overlapping cluster.
  const vertices = crown.attributes.position, normals = crown.attributes.normal
  const normal = new T.Vector3(), radial = new T.Vector3()
  for (let i = 0; i < vertices.count; i++) {
    radial.fromBufferAttribute(vertices, i)
    radial.y = radial.y * 1.4 + 0.25
    radial.normalize()
    normal.fromBufferAttribute(normals, i)
    if (normal.dot(radial) < 0) normal.negate()
    normal.lerp(radial, 0.78).normalize()
    normals.setXYZ(i, normal.x, normal.y, normal.z)
  }
  const flowers = plant((triangle) => {
    for (let i = 0; i < 4; i++) {
      const a = i * 2.4,
        x = 0.24 * Math.sin(a),
        z = 0.24 * Math.cos(a),
        h = 0.72 + 0.2 * Math.cos(4 * i)
      triangle([0, 0, 0], [x - 0.015, h, z], [x + 0.015, h, z], 0x70ae67)
      for (let j = 0; j < 6; j++) {
        const t = (j * turn) / 6
        triangle(
          [x, h, z],
          [x + 0.11 * Math.cos(t), h + 0.1, z + 0.11 * Math.sin(t)],
          [x + 0.13 * Math.cos(t + 0.94), h + 0.07, z + 0.13 * Math.sin(t + 0.94)],
          j % 2 ? 0xfffaff : 0xffe6ef,
        )
      }
    }
  })
  return { spruce, sedge, fern, rosette, crown, flowers }
}

// Palette and dominant leaf shape change together across the eight regions.
const palettes = {
  Cinderwatch: ['sedge', 0xc8ec74, 0x96d267],
  'The Pale Keep': ['rosette', 0x8d9c99, 0x66816a],
  Blackfen: ['fern', 0x87b386, 0x538d75],
  'The Red Choir': ['sedge', 0xc97861, 0x935953],
  'Sunken Abbey': ['fern', 0x7eada7, 0x508e81],
  Ashfall: ['rosette', 0xba7856, 0x8c7267],
  Frostward: ['rosette', 0xb7dae0, 0x94b5b9],
  Crowspire: ['sedge', 0x9f99af, 0x777c92],
  'Saints’ Rest': ['fern', 0xd4aa66, 0x9b8252],
}
export function groundCover(add, ground, scatter, detail) {
  function colony(u, v, count, bearing) {
    if (!count || Math.hypot(u, v) < 8) return
    let nearest,
      best = Infinity
    for (const [region, x, z] of landmarks) {
      const square = (u - x) ** 2 + (v - z) ** 2
      if (square < best) {
        best = square
        nearest = region
      }
    }
    const [dominant, tip, base] = palettes[nearest]
    const scale = 0.63 + detail() * 0.68
    for (let j = 0; j < count; j++) {
      const a = bearing + j * 2.4,
        r = j ? 0.35 + detail() * 0.95 : 0
      const x = u + r * Math.sin(a),
        z = v + r * Math.cos(a)
      const size = scale * (0.58 + detail() * 0.62)
      const form = detail() < 0.74 ? dominant : detail() < 0.5 ? 'rosette' : 'sedge'
      if (j === 1 && nearest === 'Cinderwatch')
        add('flowers', a % 2 < 1 ? 0xffbfea : 0xbbaaff, x, ground(x, z), z, size, size, size, a)
      add(form, detail() < 0.4 ? tip : base, x, ground(x, z) - 0.018, z, size, size, size, a)
    }
  }
  // Reuse the original central clearings and scatter stream. Finer leaves
  // use their own seed, so dressing a verge cannot reposition the ruins.
  for (let i = 0; i < 5300; i++) {
    const x = scatter() * 126 - 63,
      z = scatter() * 126 - 63
    if (Math.min(Math.abs(x), Math.abs(z), Math.abs(x + z)) < 3) continue
    colony(x, z, Math.floor(scatter() * 3.55), scatter() * turn)
  }
  for (let z = -106; z < 106; z += 3.2)
    for (let x = -106; x < 106; x += 3.2) {
      const u = x + detail() * 3.2,
        v = z + detail() * 3.2
      if (Math.abs(u) < 63 && Math.abs(v) < 63) continue
      if (Math.min(Math.abs(u), Math.abs(v), Math.abs(u + v)) < 3) continue
      colony(u, v, 2 + Math.floor(detail() * 3), detail() * turn)
    }
}
