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
  // Build one layered crown. Its shaded core closes gaps between sprays,
  // with lighter upward-facing petals defining the sunlit silhouette.
  const crown = plant((triangle, leaf) => {
    for (let j = 0; j < 112; j++) {
      const a = j * 2.4,
        t = ((j + 0.5) / 112) * 2 - 1,
        r = Math.sqrt(1 - t * t) * (0.69 + 0.12 * Math.sin(j))
      const y = 0.72 * t
      const base = polar(a, r * 0.53, y * 0.63)
      const tint = t > 0.24 ? 0xfffaed : t > -0.35 ? 0xf3e0df : 0xb5acbf
      leaf(
        base,
        polar(a - 0.48, r + 0.02, y - 0.07),
        polar(a, r + 0.1, y + 0.16),
        polar(a + 0.48, r + 0.03, y),
        polar(a + 0.18, r + 0.21, y + 0.09),
        t > 0.2 ? 0xefd7c9 : 0xa996af,
        tint,
      )
      for (let k = -1; k < 2; k++)
        triangle(
          polar(a, r, y),
          polar(a + k * 0.31, r + 0.27, y + 0.19),
          polar(a + k * 0.31 + 0.18, r + 0.17, y - 0.04),
          tint,
        )
    }
  })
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
