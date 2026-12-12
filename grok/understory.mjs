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
    // Four bends carry each blade from the rooted sheath to a fine tip.
    // The upper blade turns edge-on as it falls away from the clump.
    for (let j = 0; j < 4; j++) {
      const a = j * 2.4,
        reach = 0.16 + 0.1 * Math.sin(j * 1.7)
      const height = 0.25 + 0.13 * Math.cos(j * 2.1)
      function edge(t, side) {
        const angle = a + 0.58 * t * t
        const r = 0.018 + reach * t ** 1.7
        const w = (0.015 + 0.003 * (j % 3)) * (1 - t * t) * side
        return [
          Math.sin(angle) * r + Math.cos(angle) * w,
          -0.045 + height * Math.sin(t * 2.1) + w * t,
          Math.cos(angle) * r - Math.sin(angle) * w,
        ]
      }
      const shades = [0x607966, 0x839d78, 0x9fb48a, 0xb2c294, 0xc6cb9d, 0xd0ca95]
      for (let i = 0; i < 5; i++) {
        const t = i / 5,
          u = (i + 1) / 5,
          l = edge(t, -1),
          r = edge(t, 1)
        triangle(l, r, edge(u, -1), shades[i], shades[i], shades[i + 1])
        if (i < 4) triangle(r, edge(u, 1), edge(u, -1), shades[i], shades[i + 1], shades[i + 1])
      }
    }
  })
  const fern = plant((triangle) => {
    for (let j = 0; j < 3; j++) {
      const a = j * 2.4,
        r = 0.41 + 0.09 * Math.sin(j),
        h = 0.26 + 0.09 * Math.cos(j)
      const stem = (t) => polar(a + 0.28 * t * t, r * t, h * Math.sin(t * 2.3) - 0.045)
      // A narrow rachis follows the arched line through every leaflet.
      // A single triangle spanning the arch would fill the space below it.
      for (let i = 0; i < 3; i++) {
        const start = stem(i / 3),
          end = stem((i + 1) / 3)
        const edge = (p) => [p[0] + 0.008 * Math.cos(a), p[1], p[2] - 0.008 * Math.sin(a)]
        triangle(start, edge(start), end, 0x90a87c)
        triangle(edge(start), edge(end), end, 0xa7b48c)
      }
      for (let k = 1; k <= 3; k++) {
        const t = (k - 0.28) / 3.95
        for (const side of [-1, 1]) {
          const mid = a + 0.28 * t * t + side * (0.48 - 0.2 * t)
          const shoulder = polar(mid, r * (t + 0.11), stem(t)[1] + 0.041)
          const tip = polar(mid + side * 0.07, r * (t + 0.3), stem(t)[1] + 0.026)
          const start = stem(t),
            heel = stem(t + 0.041)
          triangle(start, shoulder, heel, 0x719780, 0xafc799, 0x859e77)
          triangle(heel, shoulder, tip, 0x859e77, 0xafc799, 0xc1cda1)
        }
      }
    }
  })
  const rosette = plant((triangle) => {
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4,
        r = 0.23 + 0.09 * Math.sin(j * 3.8),
        h = 0.13 + 0.06 * Math.cos(j)
      const root = polar(a, 0.013, -0.035),
        tip = polar(a + 0.23, r, h * 0.72)
      const baseL = polar(a - 0.2, r * 0.42, h * 0.76),
        baseR = polar(a + 0.2, r * 0.42, h * 0.81)
      const rimL = polar(a - 0.07, r * 0.82, h * 0.93),
        rimR = polar(a + 0.32, r * 0.79, h)
      triangle(root, baseL, baseR, 0x5c7468, 0x99ad8e, 0x829b83)
      triangle(baseL, rimL, baseR, 0x99ad8e, 0xb2bd9a, 0x829b83)
      triangle(rimL, rimR, baseR, 0xb2bd9a, 0xa1b594, 0x829b83)
      triangle(rimL, tip, rimR, 0xb2bd9a, 0xbdc5a1, 0xa1b594)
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
  const shapes = { spruce, sedge, fern, rosette, crown, flowers }
  // The terrain batches use these R23 planting envelopes for frustum and
  // distance culling. Keep their centres stable as the silhouettes change.
  const envelopes = {
    spruce: [0.01923843, 0.49387035, -0.04383691, 0.55012961],
    sedge: [0.02066754, 0.15234093, -0.00404494, 0.33132121],
    fern: [-0.08894601, 0.20551903, 0.01515388, 0.70173846],
    rosette: [-0.08708546, 0.1005, -0.01975936, 0.29075462],
    crown: [-0.08418441, 0.05119145, -0.04238760, 1.31089882],
  }
  for (const [type, [x, y, z, radius]] of Object.entries(envelopes))
    shapes[type].boundingSphere = new T.Sphere(new T.Vector3(x, y, z), radius)
  return shapes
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
