// The mason, drowned bell keeper and rime giant share the same articulated
// skeleton. Their casting, strata and broken ice are baked into its rigid joints.
import { BufferGeometry, Color, Float32BufferAttribute, MathUtils } from 'three'
import { joint } from './forge.mjs'

const tau = 2 * Math.PI
const ink = new Color(),
  tint = new Color()
const mix = (a, b, t) => ink.setHex(a).lerp(tint.setHex(b), t).getHex()

// A closed, bevelled mineral with an inclined fracture plane. Adjacent
// facets share a colour family but retain the shadow of their cut edge.
function mineral(f, parent, base, edge, pos, size, tilt = 0, skew = 0.15, sides = 7) {
  const xyz = [],
    colors = []
  const rings = [
    [-1, 0.64],
    [-0.69, 0.97],
    [0.45, 1],
    [0.83, 0.81],
  ]
  const points = rings.map(([y, radius], j) =>
    Array.from({ length: sides }, (_, i) => {
      const a = (tau * (i + 0.3)) / sides
      const r = radius * (1 + 0.085 * Math.sin(3 * a + 0.6))
      return [
        Math.sin(a) * r + skew * y,
        y + (j === 0 ? 0 : 0.13 * Math.cos(a + 1.1)),
        Math.cos(a) * r,
      ]
    }),
  )
  function face(a, b, c, value) {
    xyz.push(...a, ...b, ...c)
    ink.setHex(mix(base, edge, value))
    for (let i = 0; i < 3; i++) colors.push(ink.r, ink.g, ink.b)
  }
  for (let i = 0; i < sides; i++) {
    const k = (i + 1) % sides
    for (let j = 0; j < 3; j++) {
      const v = [0.07, 0.19, 0.59][j] + 0.12 * Math.sin(i * 3.2 + j) ** 2
      const a = points[j][i],
        b = points[j][k],
        c = points[j + 1][k],
        d = points[j + 1][i]
      face(a, b, c, v)
      face(a, c, d, v + 0.03)
    }
    face(points[3][i], points[3][k], [skew, 1.04, -0.1], 0.66 + 0.19 * Math.cos(i) ** 2)
    face(points[0][k], points[0][i], [-skew, -1, 0], 0.02)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  f.add(parent, geo, base, pos, size, [0, 0, tilt])
}

// A cut facet ends in a single vertex. Forcing a point through a
// rectangular grid would collapse one triangle and lose its normal.
function facet(f, parent, radii, color, point) {
  const positions = [],
    colors = [],
    indices = []
  let prev
  for (let row = 0; row < radii.length; row++) {
    const t = row / (radii.length - 1)
    const left = positions.length / 3
    const right = left + (radii[row] === 0 ? 0 : 1)
    for (let index = left; index <= right; index++) {
      positions.push(...point(index - left, t))
      ink.setHex(color(t))
      colors.push(ink.r, ink.g, ink.b)
    }
    if (prev) {
      if (prev.left !== prev.right) indices.push(prev.left, prev.right, left)
      if (left !== right) indices.push(prev.right, right, left)
    }
    prev = { left, right }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  f.add(parent, geometry, 0xffffff, [0, 0, 0], [1, 1, 1])
}

export function crownCrystal(f, parent) {
  const radii = [0, 0.105, 0.087, 0]
  const heights = [-0.173, -0.061, 0.013, 0.22]
  for (let side = 0; side < 5; side++) {
    const base = side % 2 ? f.iron : f.steel
    facet(
      f,
      parent,
      radii,
      (t) => (t >= 1 ? f.trim : t > 0.6 ? f.rune : base),
      (u, t) => {
        const a = ((side + u) * tau) / 5 + 0.17 * t
        const j = Math.round(t * 3)
        return [radii[j] * Math.sin(a), heights[j], radii[j] * Math.cos(a)]
      },
    )
  }
}

// The ridge twists up to a single chipped tip; the darker flank remains
// visible beside the snow face even in the arena's broad daylight.
export function iceShard(f, parent, origin, width, height, lean, depth, c) {
  const [x, y, z] = origin
  const widths = [0.58, 1, 0.72, 0.44, 0]
  const levels = [0, 0.2, 0.61, 0.8, 1]
  const point = (u, t) => {
    const i = Math.round(t * 4),
      h = levels[i],
      a = tau * u + 0.57 + h * 0.29
    return [
      x + lean * h * (0.68 + 0.32 * h) + Math.sin(a) * width * widths[i],
      y + height * (h + 0.095 * Math.sin(a + 0.3) * widths[i]),
      z + 0.044 * h * h + Math.cos(a) * depth * widths[i],
    ]
  }
  for (let face = 0; face < 5; face++) {
    facet(
      f,
      parent,
      widths,
      (t) =>
        mix(c.iron, c.trim, 0.12 + 0.55 * t + 0.24 * Math.cos((tau * (face + 0.5)) / 5 + 0.5) ** 2),
      (u, t) => point((face + u) / 5, t),
    )
  }
  // A sliver of the interior catches light along one buried fracture.
  facet(
    f,
    parent,
    widths,
    (t) => mix(c.steel, c.rune, 0.35 + 0.5 * t),
    (u, t) => {
      const v = point(0.13 + 0.045 * u, t)
      return [v[0], v[1], v[2] + 0.002]
    },
  )
}

function bellCoat(f, chest, c) {
  // The slit rises to a Gothic point. Fluted bronze falls around the green
  // core, flaring out into a heavy lip over the hips.
  function mantle(u, t, lift = 0) {
    const gap = 0.12 + 0.4 * (1 - t) ** 1.6
    const a = gap + (tau - 2 * gap) * u
    const radius = 0.285 + 0.16 * (1 - t) ** 1.9 + 0.02 * Math.sin(Math.PI * t)
    const flute = 0.012 * Math.cos(8 * a + 0.7 * t) * Math.sin(Math.PI * t)
    return [
      Math.sin(a) * (radius + flute + lift),
      0.025 + 0.64 * t + 0.045 * Math.cos(4 * a) * (1 - t) ** 2,
      Math.cos(a) * (0.7 * radius + flute + lift) - 0.015,
    ]
  }
  const verdigris = (u, t) =>
    mix(
      c.steel,
      c.trim,
      0.15 + 0.42 * Math.sin(Math.PI * t) ** 2 + 0.22 * Math.cos(tau * 8 * u + 0.7 * t) ** 2,
    )
  f.shell(chest, verdigris, 36, 10, mantle)
  for (const [v, width] of [
    [0.025, 0.035],
    [0.135, 0.022],
    [0.88, 0.032],
  ])
    f.shell(chest, c.trim, 36, 1, (u, t) => mantle(u, v + width * t, 0.004))
  for (const side of [0, 1])
    f.shell(chest, c.trim, 1, 12, (u, t) => mantle(side ? 1 - u * 0.009 : u * 0.009, t, 0.004))
}

export function buildGolem(f, { body, chest, head }, design, c) {
  const { iron, steel, trim, rune, cloth } = c
  const rime = design?.element === 'rime',
    bell = design?.element === 'bell'
  const ledge = (parent, pos, size, tilt = 0, base = iron, edge = steel, skew = 0.15) =>
    mineral(f, parent, base, edge, pos, size, tilt, skew, bell ? 10 : 7)
  const grips = []
  // Leave a black reveal round the core. Floating keystones share one
  // moving joint, beneath the static chest arches.
  ledge(chest, [0, 0.02, -0.015], [0.28, 0.24, 0.18], 0, cloth, iron)
  ledge(chest, [0, 0.38, -0.065], [0.43, 0.3, 0.21], 0, iron, steel)
  const heart = joint(chest, 'faultHeart', 0, 0.36, 0.168)
  ledge(heart, [0, 0, 0], [0.151, 0.192, 0.073], -0.08, cloth, trim)
  f.plate(
    heart,
    rune,
    [
      [-0.066, 0.083],
      [0.031, 0.139],
      [0.076, 0.009],
      [-0.034, -0.109],
    ],
    0.073,
    0.025,
  )
  f.rod(heart, rune, [-0.019, -0.067, 0.094], [0.025, 0.073, 0.099], 0.014, 0.009)

  if (bell) bellCoat(f, chest, c)
  for (const s of [-1, 1]) {
    // Two load-bearing ribs form a pointed arch in bronze, a fault
    // line in basalt and a shelf of pale ice on the glacier.
    if (!bell) {
      ledge(chest, [s * 0.263, 0.43, 0.1], [0.14, 0.3, 0.15], -s * 0.56, steel, trim)
      ledge(chest, [s * 0.201, 0.17, 0.102], [0.095, 0.188, 0.115], s * 0.5)
      f.rod(chest, trim, [s * 0.114, 0.59, 0.219], [s * 0.294, 0.437, 0.23], 0.022, 0.013)
      if (rime)
        for (let i = 0; i < 3; i++)
          iceShard(
            f,
            chest,
            [s * (0.16 + 0.066 * i), 0.17 + 0.065 * i, 0.17 - i * 0.025],
            0.072,
            0.32 - i * 0.025,
            s * 0.08,
            0.075,
            c,
          )
    }
    const hip = joint(body, 'hip' + s, s * 0.25, 0.99, 0)
    const knee = joint(hip, 'knee' + s, 0, -0.45, 0.015)
    const ankle = joint(knee, 'ankle' + s, 0, -0.438, 0)
    ledge(hip, [0, -0.19, -0.009], [0.182, 0.283, 0.169], s * 0.1)
    ledge(knee, [0, -0.212, -0.01], [0.165, 0.247, 0.158], -s * 0.07)
    ledge(knee, [0, -0.066, 0.079], [0.188, 0.154, 0.143], s * 0.12, steel, trim)
    ledge(ankle, [0, -0.001, 0.081], [0.196, 0.113, 0.248], 0, iron, steel, 0)
    for (let i = 0; i < 2; i++)
      ledge(ankle, [(i - 0.5) * 0.142, -0.056, 0.206], [0.083, 0.056, 0.105], 0, steel, trim, 0)
    const arm = joint(chest, 'arm' + s, s * 0.53, 0.56, 0)
    const hand = joint(arm, 'hand' + s, 0, -0.35, 0.03)
    grips.push(joint(hand, 'grip' + s, 0, -0.26, 0.03))
    ledge(arm, [0, -0.13, 0], [0.175, 0.215, 0.162], s * 0.12)
    ledge(arm, [s * 0.029, 0.012, -0.005], [0.275, 0.184, 0.225], -s * 0.27, steel, trim)
    ledge(hand, [0, -0.14, 0.008], [0.22, 0.225, 0.181], s * 0.09)
    ledge(hand, [s * 0.021, -0.246, 0.059], [0.212, 0.139, 0.162], -s * 0.15, steel, trim)
    for (let i = 0; i < 3; i++)
      ledge(hand, [(i - 1) * 0.111, -0.302, 0.148], [0.062, 0.103, 0.071], -s * 0.06)
    ledge(hand, [-s * 0.178, -0.19, 0.103], [0.067, 0.108, 0.078], -s * 0.34)
    // Forked seams run across the leading fist rather than washing out
    // the full stone. Bronze uses old caulking; ice and basalt expose ore.
    f.rod(hand, trim, [s * 0.166, -0.24, 0.164], [s * 0.083, -0.181, 0.205], 0.012, 0.009)
    f.rod(hand, rune, [s * 0.083, -0.181, 0.205], [s * 0.021, -0.22, 0.225], 0.01, 0.005)
    if (rime) iceShard(f, hand, [s * 0.105, -0.165, -0.005], 0.12, 0.26, s * 0.13, 0.13, c)
    if (!design) {
      // A stepped, offset basalt outcrop makes the roadside mason
      // recognizable even before its incandescent seams come into view.
      for (let i = 0; i < (s === 1 ? 3 : 2); i++) {
        const h = 0.195 + 0.065 * i
        ledge(
          arm,
          [s * (0.04 + i * 0.086), 0.12 + h * 0.45, -0.09 - i * 0.024],
          [0.097, h, 0.092],
          -s * (0.14 + 0.15 * i),
          iron,
          steel,
        )
      }
    }
  }
  ledge(head, [0, 0.082, 0], [0.203, 0.213, 0.153], 0, iron, steel, 0)
  // The carved brow overhangs the recessed eye. Keep the face pale
  // against dark stone even when the giant turns away from the key light.
  for (const s of [-1, 1]) {
    ledge(head, [s * 0.1, 0.133, 0.147], [0.122, 0.063, 0.075], s * 0.27, steel, trim)
    f.rod(head, rune, [s * 0.034, 0.1, 0.225], [s * 0.157, 0.139, 0.211], 0.018, 0.011, true)
    ledge(head, [s * 0.105, -0.013, 0.101], [0.089, 0.112, 0.09], -s * 0.26)
  }
  ledge(head, [0, 0.018, 0.154], [0.052, 0.105, 0.071], 0, steel, trim)
  if (rime) {
    // A glacier breaks into a high cornice on one side and a lower
    // fractured shelf on the other. Dark blue cut faces show the ice depth.
    for (const s of [-1, 1]) {
      const arm = chest.getObjectByName('arm' + s)
      for (let i = 0; i < 3; i++) {
        const h = (s === 1 ? 0.64 : 0.36) - i * 0.072
        iceShard(
          f,
          arm,
          [s * (0.02 + 0.104 * i), 0.061 - i * 0.025, -0.025 - i * 0.065],
          0.17 - i * 0.013,
          h,
          s * (0.22 + 0.043 * i),
          0.121,
          c,
        )
      }
    }
  }
  design?.dress({ ...f, body, chest, head, ...c, left: grips[0], right: grips[1] })
}

export function moveGolemHeart(heart, dt, draw, cut, guard, recoil) {
  // Unseat on windup, lock the core behind the ribs at contact or guard.
  heart.position.z = MathUtils.damp(
    heart.position.z,
    0.168 + 0.058 * draw - 0.047 * guard - 0.03 * cut,
    12,
    dt,
  )
  heart.rotation.z = MathUtils.damp(
    heart.rotation.z,
    0.28 * draw - 0.19 * cut + 0.14 * recoil,
    9,
    dt,
  )
}
