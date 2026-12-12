import * as T from 'three'
import { joint } from './forge.mjs'

const tau = Math.PI * 2
// Hair, rim light, complexion, characteristic sweep, and fall of the side locks.
const looks = {
  marshal: [0x56232f, 0xcd7164, 0xf2bc95, 0.9, 0.32],
  ironwright: [0x313447, 0x8291ac, 0xae785d, -0.9, 0.15],
  watchtower: [0x543b2d, 0xcd9a65, 0xce936e, 0.3, 0.27],
  aegis: [0x273c50, 0x74acb8, 0xa97863, -0.5, 0.38],
  oathkeeper: [0xc1a383, 0xffeabc, 0xdfac8b, -0.95, 0.4],
  runekeeper: [0x403452, 0xc695dd, 0xbe8d76, 0.6, 0.59],
  glasswing: [0x8fc1be, 0xe5ffeb, 0xf0c7ac, -0.8, 0.56],
  astrolabe: [0x383957, 0x9b9fc8, 0xb67d64, 0.9, 0.48],
  augur: [0x8b4f50, 0xe49c8f, 0xe3b89b, -0.4, 0.54],
  pathfinder: [0x3a4441, 0x9da980, 0xd8a97e, 0.85, 0.27],
  thorn: [0x69364d, 0xd08599, 0xb17863, -0.75, 0.37],
  goldveil: [0xb17e3d, 0xfce49e, 0xe7b48d, 0.5, 0.57],
  herald: [0x383749, 0x8c90bb, 0xc9886a, -0.55, 0.22],
}
const profile = [
  [-0.16, 0.026, 0.064],
  [-0.137, 0.062, 0.105],
  [-0.1, 0.115, 0.141],
  [-0.045, 0.173, 0.165],
  [0.06, 0.209, 0.186],
  [0.15, 0.212, 0.19],
  [0.24, 0.193, 0.17],
  [0.31, 0.144, 0.14],
  [0.35, 0.034, 0.05],
]
function radii(y) {
  let i = 1
  while (i < profile.length - 1 && profile[i][0] < y) i++
  const a = profile[i - 1],
    b = profile[i],
    t = T.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1)
  return [T.MathUtils.lerp(a[1], b[1], t), T.MathUtils.lerp(a[2], b[2], t)]
}
function front(x, y) {
  const [w, d] = radii(y)
  return d * Math.sqrt(Math.max(0.045, 1 - (x / w) ** 2))
}
function patch(w, bone, color, points, lit = false) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
  w.add(bone, geo, color, [0, 0, 0], [1, 1, 1], null, lit)
}
// Tapered curved locks with a ridged cross section. A narrow off-center
// highlight follows the bend, rather than reflecting like metal.
function lock(w, bone, path, width, hair, shine, angle) {
  const c = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
  const across = new T.Vector3(Math.cos(angle), 0, -Math.sin(angle))
  const normal = new T.Vector3(Math.sin(angle), 0, Math.cos(angle))
  const at = (t, u) => {
    const r = width * (0.18 + 0.94 * Math.sin(Math.PI * t)) * (1 - t ** 3)
    return c
      .getPoint(t)
      .addScaledVector(across, r * u)
      .addScaledVector(normal, r * 0.42 * (1 - u * u))
      .toArray()
  }
  const tint = new T.Color(hair),
    highlight = new T.Color(shine)
  w.shell(
    bone,
    (u, t) =>
      tint
        .setHex(hair)
        .lerp(highlight, 0.06 + 0.22 * Math.sin(t * Math.PI) ** 2 * (1 - Math.abs(u * 2 - 1)))
        .getHex(),
    4,
    8,
    (u, t) => at(t, u * 2 - 1),
    true,
  )
  w.shell(
    bone,
    shine,
    1,
    5,
    (u, t) => {
      const p = at(0.18 + t * 0.47, -0.31 + u * 0.15 * Math.sin(t * Math.PI))
      p[2] += 0.0015 * Math.cos(angle)
      p[0] += 0.0015 * Math.sin(angle)
      return p
    },
    true,
  )
}

export function portrait(w, head, kind, alias, iris) {
  const [hair, shine, skin, sweep, length] =
    looks[alias] ?? looks[{ warden: 'marshal', seer: 'runekeeper', ranger: 'pathfinder' }[kind]]
  const ink = 0x302736
  const pigment = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t).getHex()
  const tint = new T.Color(),
    rose = new T.Color(0xc17777),
    shade = new T.Color(0xa56a69)
  w.shell(
    head,
    (u, v) => {
      const a = Math.min(u, 1 - u) * tau,
        y = -0.16 + 0.51 * v
      const cheek = Math.exp(-((a - 0.77) ** 2 / 0.12 + (y - 0.026) ** 2 / 0.0014))
      const hairline = Math.max(0, Math.min(1, (y - 0.129) / 0.14))
      return tint
        .setHex(skin)
        .lerp(rose, cheek * 0.265)
        .lerp(shade, hairline * 0.28 + 0.12 * (1 - v) ** 3)
        .getHex()
    },
    40,
    30,
    (u, v) => {
      const y = -0.16 + 0.51 * v,
        [x, z] = radii(y)
      return [x * Math.sin(tau * u), y, z * Math.cos(tau * u)]
    },
    true,
  )
  const lashes = joint(head, 'lashes', 0, 0.077, 0.002)
  for (const side of [-1, 1]) {
    w.gem(head, skin, [side * 0.2, 0.043, -0.002], [0.036, 0.061, 0.031], null, 'textile')
    w.rod(head, iris, [side * 0.21, 0.002, 0.012], [side * 0.21, -0.068, 0.015], 0.009, 0.005, true)
    // Both almond-shaped eyes lie on the cheek surface, including their liner.
    const eye = (u, v, offset = 0.004) => {
      const x = side * (0.093 + u * 0.068),
        y = 0.079 + 0.012 * u + v * 0.031
      return [x, y - 0.077, front(x, y) + offset]
    }
    const edge = (u, upper) => Math.sqrt(Math.max(0, 1 - u * u)) * (upper ? 1 : -0.73)
    const sheet = (color, fn) => {
      const triangles = []
      for (let i = 0; i < 14; i++) {
        const u = i / 7 - 1,
          v = (i + 1) / 7 - 1
        triangles.push(fn(u, 0), fn(u, 1), fn(v, 1), fn(u, 0), fn(v, 1), fn(v, 0))
      }
      patch(w, lashes, color, triangles, true)
    }
    sheet(0xf2e2d6, (u, t) => eye(u, T.MathUtils.lerp(edge(u, false), edge(u, true) * 0.8, t)))
    // The iris follows the cheek curvature and is cropped by the resting upper lid.
    function irisDisc(ux, vy, rx, ry, color, layer) {
      const tris = []
      const point = (x, y) =>
        eye(x, T.MathUtils.clamp(y, edge(x, false) + 0.008, edge(x, true) * 0.8 - 0.009), layer)
      for (let i = 0; i < 32; i++) {
        const a = (i * tau) / 32,
          b = ((i + 1) * tau) / 32
        tris.push(
          point(ux, vy),
          point(ux + rx * Math.cos(a), vy + ry * Math.sin(a)),
          point(ux + rx * Math.cos(b), vy + ry * Math.sin(b)),
        )
      }
      patch(w, lashes, color, tris, true)
    }
    irisDisc(-0.05, 0.13, 0.58, 1.04, ink, 0.008)
    irisDisc(-0.05, 0.11, 0.48, 0.87, pigment(ink, iris, 0.3), 0.009)
    irisDisc(-0.05, -0.14, 0.398, 0.56, pigment(ink, iris, 0.68), 0.011)
    irisDisc(-0.05, 0.18, 0.22, 0.66, ink, 0.013)
    irisDisc(-0.26, 0.39, 0.104, 0.21, 0xfff7e4, 0.015)
    irisDisc(0.15, -0.39, 0.062, 0.11, 0xffe1af, 0.015)
    sheet(ink, (u, t) => eye(u, edge(u, true) * 0.79 + t * 0.22 * (1.1 + u * 0.68), 0.016))
    const wing = eye(1, 0, 0.017)
    patch(
      w,
      lashes,
      ink,
      [eye(0.69, 0.79, 0.017), wing, [wing[0] + side * 0.014, wing[1] + 0.012, wing[2] - 0.004]],
      true,
    )
    const brow = []
    for (let i = 0; i < 6; i++) {
      const point = (t, v) => {
        const x = side * (0.04 + 0.127 * t),
          y = 0.129 + 0.024 * Math.sin(t * 2) + 0.011 * t + v * 0.013 * (1 - t * 0.75)
        return [x, y, front(x, y) + 0.006]
      }
      const t = i / 6,
        b = (i + 1) / 6
      brow.push(point(t, 0), point(t, 1), point(b, 1), point(t, 0), point(b, 1), point(b, 0))
    }
    patch(w, head, pigment(hair, 0x3b2b36, 0.4), brow, true)
  }
  const nose = [0, 0.002, 0.202]
  patch(
    w,
    head,
    skin,
    [
      [-0.018, 0.018, 0.185],
      [0, 0.072, 0.183],
      nose,
      nose,
      [0, 0.072, 0.183],
      [0.019, 0.012, 0.183],
    ],
    false,
  )
  patch(
    w,
    head,
    pigment(skin, 0xb57871, 0.23),
    [nose, [0.019, 0.012, 0.183], [0.006, -0.005, 0.182]],
    true,
  )
  for (const side of [-1, 1]) {
    const lip = (x, y, z = 0) => [side * x, y, front(x, y) + 0.004 + z]
    // A curved mouth opening and raised lower lip survive the roster camera's distance.
    w.shell(head, 0x733e46, 8, 2, (u, v) => {
      const y = -0.061 + 0.009 * u * u - (1 - u * u) * v * 0.013
      return lip(0.06 * u, y, 0.005 + 0.004 * Math.sin(Math.PI * v))
    })
    w.shell(
      head,
      pigment(skin, 0xc88280, 0.65),
      8,
      2,
      (u, v) =>
        lip(
          0.052 * u,
          -0.075 + 0.013 * u * u - 0.009 * v * (1 - u),
          0.006 + 0.007 * Math.sin(Math.PI * v),
        ),
      true,
    )
    for (let j = 0; j < 3; j++) {
      const x = 0.116 + j * 0.012,
        y = 0.021 + 0.005 * j
      patch(
        w,
        head,
        pigment(skin, 0xd98683, 0.29),
        [lip(x, y), lip(x + 0.01, y + 0.008), lip(x + 0.002, y - 0.0015)],
        true,
      )
    }
  }
  w.shell(
    head,
    hair,
    36,
    15,
    (u, v) => {
      const a = u * tau,
        end = 1.17 + 0.78 * (1 - Math.cos(a))
      const lat = 0.015 + v * end
      const y = 0.11 + 0.263 * Math.cos(lat)
      const [faceWidth, faceDepth] = radii(Math.min(y, 0.35))
      const crown = Math.min(1, Math.max(0, (0.373 - y) / 0.023))
      return [
        Math.max(0.225 * Math.sin(lat), (faceWidth + 0.012) * crown) * Math.sin(a),
        y,
        Math.max(0.218 * Math.sin(lat), (faceDepth + 0.016) * crown) * Math.cos(a) - 0.004,
      ]
    },
    true,
  )
  const tresses = joint(head, 'tresses', 0, 0, -0.005)
  for (let i = 0; i < 15; i++) {
    const a = 0.91 + ((tau - 1.82) * i) / 14,
      x = Math.sin(a),
      z = Math.cos(a),
      l = length * (0.7 + 0.25 * Math.cos(i * 2.4))
    lock(
      w,
      tresses,
      [
        [x * 0.12, 0.32, z * 0.12],
        [x * 0.215, 0.2, z * 0.191],
        [x * 0.222, 0.02, z * 0.198],
        [x * (0.204 + 0.06 * Math.sin(i)) + 0.045 * sweep, -l * 0.81, z * 0.18 - 0.053],
      ],
      0.054,
      hair,
      shine,
      a,
    )
  }
  for (let i = -3; i <= 3; i++) {
    const u = i / 3,
      x = u * 0.185
    const fall = 0.142 + 0.087 * Math.abs(u + 0.32 * sweep) + 0.028 * Math.sin(i * 2.8)
    lock(
      w,
      head,
      [
        [x * 0.29 - 0.063 * sweep, 0.324 + 0.012 * Math.cos(i), 0.051],
        [x * 0.71 - 0.045 * sweep, 0.301 - 0.021 * Math.abs(u), 0.154 - 0.031 * u * u],
        [x + 0.006 * sweep, 0.235, 0.202 - 0.043 * u * u],
        [x + 0.045 * sweep, fall, 0.211 - 0.068 * u * u],
      ],
      0.042 + 0.01 * Math.cos(i),
      hair,
      pigment(hair, shine, 0.65),
      u * 0.57,
    )
  }
  const long = length > 0.39
  const sides = alias === 'glasswing' || alias === 'augur' ? [-1, 1] : [sweep > 0 ? 1 : -1]
  for (const side of sides) {
    const y = long ? 0.14 : 0.23,
      x = side * (sides.length === 1 ? 0.093 : 0.16)
    w.gem(tresses, hair, [x, y, -0.19], [0.088, 0.105, 0.087], null, 'textile')
    w.ring(tresses, iris, [x, y - 0.016, -0.224], 0.073, 0.008, [Math.PI / 2, 0.14, 0])
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57
      lock(
        w,
        tresses,
        [
          [x, y, -0.22],
          [x + 0.061 * Math.cos(a), y - 0.12, -0.27 + 0.046 * Math.sin(a)],
          [
            x + side * 0.067 + 0.049 * Math.cos(a),
            y - (long ? 0.36 : 0.21),
            -0.24 + 0.048 * Math.sin(a),
          ],
          [x + side * 0.12 + 0.05 * Math.cos(a), y - (long ? 0.55 : 0.32) + 0.04 * i, -0.29],
        ],
        0.043,
        hair,
        pigment(shine, hair, 0.35),
        2.4 * side + i * 0.2,
      )
    }
  }
  return skin
}
