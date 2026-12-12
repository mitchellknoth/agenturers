import * as T from 'three'
import { canopyGeometry, spruceGeometry } from './canopy.mjs'
import { landmarks } from './regions.mjs'
const turn = Math.PI * 2
const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r]

// Folded leaves carry color from their dark axil to their sunward ridge. Opaque
// double-sided geometry keeps the fine silhouettes depth-tested without alpha sorting.
function plant(draw) {
  const positions = [],
    colors = []
  const tint = new T.Color()
  function triangle(a, b, c, ink, bInk = ink, cInk = ink) {
    positions.push(...a, ...b, ...c)
    for (const shade of [ink, bInk, cInk]) {
      tint.setHex(shade)
      colors.push(tint.r, tint.g, tint.b)
    }
  }
  draw(triangle)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

export function vegetationShapes() {
  const spruce = spruceGeometry()
  const sedge = plant((triangle) => {
    // Broad at the soil, turning edge-on as each blade arches outwards.
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4,
        reach = 0.19 + 0.12 * Math.sin(j * 1.7),
        height = 0.25 + 0.16 * Math.cos(j * 2.1)
      const width = 0.021 + 0.013 * (j % 3)
      const p = (t, s) => {
        const r = 0.027 + reach * t * t
        const edge = width * (1 - t) * s
        return [
          Math.sin(a) * r + Math.cos(a) * edge,
          -0.045 + height * Math.sin(t * 2.12),
          Math.cos(a) * r - Math.sin(a) * edge,
        ]
      }
      const left = p(0.53, -1),
        right = p(0.53, 1),
        mid = p(0.53, 0)
      mid[1] += 0.025
      triangle(p(0, -1), left, mid, 0x535e54, 0x92a182, 0xa6b692)
      triangle(p(0, -1), mid, p(0, 1), 0x768b72)
      triangle(mid, right, p(0, 1), 0x93a585)
      triangle(left, p(1, 0), mid, 0xabb78e, 0xd8cd9d, 0x9baa85)
      triangle(mid, p(1, 0), right, 0x9ab499)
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
  const rosette = plant((triangle) => {
    // Soft, spoon-shaped leaves turn back toward the ground at the tip.
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4,
        r = 0.24 + 0.1 * Math.sin(j * 3.8),
        h = 0.11 + 0.1 * Math.cos(j)
      const root = polar(a, 0.016, -0.03),
        left = polar(a - 0.26, r * 0.7, h * 0.88)
      const vein = polar(a, r * 0.72, h * 1.1),
        right = polar(a + 0.29, r * 0.71, h * 0.86)
      const tip = polar(a + 0.09, r, h * 0.84)
      triangle(root, left, vein, 0x596e6b, 0x899f87, 0xaab79c)
      triangle(root, vein, right, 0x526865, 0xaab79c, 0x829981)
      triangle(left, tip, vein, 0x899f87, 0xa8b59a, 0xafbca1)
      triangle(vein, tip, right, 0xafbca1, 0xb2b698, 0x829981)
    }
  })
  const crown = canopyGeometry()
  const flowers = plant((triangle) => {
    // A low spray with a shaded stem, nodding corollas and two basal leaves.
    for (let i = 0; i < 3; i++) {
      const a = i * 2.4,
        h = [0.48, 0.31, 0.57][i]
      const base = polar(a, 0.035, -0.055)
      const bend = polar(a, 0.054, h * 0.63)
      const head = polar(a + 0.23, 0.158 + 0.035 * i, h)
      triangle(base, bend, [bend[0] + 0.014, bend[1], bend[2] + 0.008], 0x60745a)
      triangle(bend, head, [bend[0] + 0.014, bend[1], bend[2] + 0.008], 0x839074)
      triangle(base, polar(a + 0.35, 0.12, 0.11), polar(a, 0.2, 0.12), 0x768862)
      for (let j = 0; j < 5; j++) {
        const b = (j * turn) / 5 + a
        const rim = (angle, rise, y) => [
          head[0] + Math.cos(angle) * rise,
          h + y + 0.029 * Math.cos(angle - a),
          head[2] + Math.sin(angle) * rise,
        ]
        const left = rim(b - 0.48, 0.049, 0.014),
          right = rim(b + 0.48, 0.05, 0.019)
        triangle(head, left, right, 0xc7a264, 0xf8dce3, 0xfce1d7)
        triangle(left, rim(b + 0.14, 0.08, 0.033), right, j % 2 ? 0xfff1da : 0xf9e6e9)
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
