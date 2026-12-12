import * as T from 'three'
import { coiffure } from './coiffure.mjs'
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
// Radii and longitudinal center of horizontal sections, from chin to crown.
const sections = new T.CatmullRomCurve3(
  [
    [-0.161, 0.007, 0.033],
    [-0.142, 0.046, 0.077],
    [-0.111, 0.085, 0.116],
    [-0.072, 0.127, 0.144],
    [-0.017, 0.161, 0.161],
    [0.041, 0.18, 0.173],
    [0.106, 0.184, 0.179],
    [0.183, 0.181, 0.169],
    [0.25, 0.164, 0.141],
    [0.307, 0.12, 0.109],
    [0.345, 0.038, 0.046],
  ].map(([y, x, z]) => new T.Vector3(x, y, z)),
)
const gaussian = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
const rings = Array.from({ length: 193 }, (_, i) => sections.getPoint(i / 192))
function section(y) {
  let low = 0,
    high = rings.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (rings[mid].y < y) low = mid
    else high = mid
  }
  const a = rings[low],
    b = rings[high]
  return a.clone().lerp(b, T.MathUtils.clamp((y - a.y) / (b.y - a.y), 0, 1))
}
function patch(w, bone, color, points, lit = false) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
  w.add(bone, geo, color, [0, 0, 0], [1, 1, 1], null, lit)
}
export function portrait(w, head, kind, alias, iris) {
  if (!Object.hasOwn(looks, alias))
    alias = { warden: 'marshal', seer: 'runekeeper', ranger: 'pathfinder' }[kind]
  const [hair, shine, skin, sweep, length] = looks[alias]
  const grin = alias === 'ironwright'
  const soft = alias === 'runekeeper'
  const breadth = ['ironwright', 'watchtower', 'marshal'].includes(alias) ? 1.045 : 0.978
  const center = (y) => 0.084 * Math.exp(-(((y + 0.16) / 0.085) ** 2))
  const relief = (x, y) =>
    0.009 * gaussian(x, y, 0, 0.054, 0.032, 0.075) +
    0.007 * gaussian(x, y, 0, 0.005, 0.036, 0.026) +
    0.001 * gaussian(Math.abs(x), y, 0.017, -0.002, 0.011, 0.011) +
    0.012 * gaussian(Math.abs(x), y, 0.102, 0.025, 0.049, 0.035) -
    0.008 * gaussian(Math.abs(x), y, 0.087, 0.087, 0.05, 0.03) +
    0.009 * gaussian(x, y, 0, -0.064, 0.053, 0.031)
  const front = (x, y) => {
    const r = section(y),
      c = Math.sqrt(Math.max(0.001, 1 - (x / (r.x * breadth)) ** 2))
    return center(y) + r.z * c + relief(x, y) * c
  }
  const ink = 0x302736
  const pigment = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t).getHex()
  const tint = new T.Color(),
    rose = new T.Color(0xc17777),
    shade = new T.Color(0xa56a69)
  w.shell(
    head,
    (u, v) => {
      const a = Math.abs(u - 0.5) * tau,
        y = -0.16 + 0.51 * v
      const cheek = Math.exp(-((a - 0.77) ** 2 / 0.12 + (y - 0.026) ** 2 / 0.0014))
      const socket = Math.exp(-((a - 0.49) ** 2 / 0.085 + (y - 0.109) ** 2 / 0.00058))
      const jaw = Math.exp(-((a - 0.95) ** 2 / 0.35 + (y + 0.084) ** 2 / 0.006))
      const hairline = Math.max(0, Math.min(1, (y - 0.129) / 0.14))
      return tint
        .setHex(skin)
        .lerp(rose, cheek * 0.39)
        .lerp(shade, hairline * 0.28 + 0.12 * (1 - v) ** 3 + 0.23 * socket + 0.13 * jaw)
        .getHex()
    },
    56,
    40,
    (u, v) => {
      const y = -0.161 + 0.506 * v,
        r = section(y),
        c = Math.cos(tau * (u - 0.5))
      const x = r.x * breadth * Math.sin(tau * (u - 0.5))
      return [x, y, center(y) + r.z * c + relief(x, y) * Math.max(0, c)]
    },
    true,
  )
  const lashes = joint(head, 'lashes', 0, 0.077, 0.002)
  for (const side of [-1, 1]) {
    w.gem(head, skin, [side * 0.177, 0.043, -0.002], [0.026, 0.047, 0.022], null, 'textile')
    const metal = ['seer', 'ranger'].includes(kind) ? 0xd6b87c : 0xbac6d2
    w.ring(head, metal, [side * 0.19, 0.004, 0.016], 0.016, 0.0027, [0, side * 0.5, 0])
    if (side === Math.sign(sweep) || length > 0.39) {
      w.rod(head, metal, [side * 0.19, -0.009, 0.016], [side * 0.193, -0.045, 0.015], 0.0025)
      w.gem(head, iris, [side * 0.193, -0.052, 0.015], [0.007, 0.016, 0.005])
    }
    // Both almond-shaped eyes lie on the cheek surface, including their liner.
    const eye = (u, v, offset = 0.004) => {
      const x = side * (0.081 + u * 0.058),
        y =
          0.079 +
          (soft ? -0.003 : kind === 'ranger' ? 0.015 : 0.01) * u +
          v * (soft ? 0.02 : grin ? 0.018 : kind === 'seer' ? 0.025 : 0.022)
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
    sheet(0xffefe7, (u, t) => eye(u, T.MathUtils.lerp(edge(u, false), edge(u, true) * 0.8, t)))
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
    // Fan-shaped striations brighten toward the lower iris.
    for (let i = 0; i < 7; i++) {
      const a = (0.15 + i * 0.116) * Math.PI
      const x = Math.cos(a),
        y = -Math.sin(a)
      patch(
        w,
        lashes,
        pigment(iris, 0xffe9b6, 0.28),
        [
          eye(-0.05 + 0.21 * x, 0.07 + 0.37 * y, 0.012),
          eye(-0.05 + 0.38 * x, -0.02 + 0.55 * y, 0.012),
          eye(-0.05 + 0.36 * x + 0.034, -0.02 + 0.52 * y, 0.012),
        ],
        true,
      )
    }
    irisDisc(-0.05, 0.18, 0.22, 0.66, ink, 0.013)
    irisDisc(-0.26, 0.39, 0.104, 0.21, 0xfff7e4, 0.015)
    irisDisc(0.15, -0.39, 0.062, 0.11, 0xffe1af, 0.015)
    sheet(ink, (u, t) => eye(u, edge(u, true) * 0.79 + t * 0.22 * (1.1 + u * 0.68), 0.016))
    // A fine lid crease and broken lower lashes give the eyes depth in profile.
    sheet(pigment(skin, ink, 0.25), (u, t) =>
      eye(u * 0.83, edge(u, true) * 0.85 + 0.38 + t * 0.07, 0.009),
    )
    for (let i = 0; i < 3; i++) {
      const u = 0.57 + i * 0.13
      patch(
        w,
        lashes,
        ink,
        [
          eye(u, edge(u, true) * 0.84, 0.017),
          eye(u + 0.088, edge(u + 0.088, true) * 0.9, 0.017),
          eye(u + 0.15, edge(u, true) * 0.87 + 0.2, 0.017),
        ],
        true,
      )
    }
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
        const x = side * (0.033 + 0.118 * t),
          y =
            (grin ? 0.11 + 0.023 * t + side * 0.008 : 0.115) +
            0.021 * Math.sin(t * 2) +
            0.008 * t +
            v * (grin ? 0.014 : 0.008) * (1 - t * 0.75)
        return [x, y, front(x, y) + 0.006]
      }
      const t = i / 6,
        b = (i + 1) / 6
      brow.push(point(t, 0), point(t, 1), point(b, 1), point(t, 0), point(b, 1), point(b, 0))
    }
    patch(w, head, pigment(hair, 0x3b2b36, 0.4), brow, true)
  }
  {
    const ink = pigment(skin, 0x734442, 0.42)
    w.shell(
      head,
      ink,
      6,
      1,
      (u, v) => {
        const x = 0.004 + 0.012 * u,
          y = -0.007 + 0.003 * Math.sin(Math.PI * u) + v * 0.0018
        return [x, y, front(x, y) + 0.0015]
      },
      true,
    )
  }
  const mouthWidth = grin ? 0.057 : 0.041
  const mouth = (u) =>
    -0.066 +
    (grin ? 0.015 * u * u + 0.006 * u : 0) +
    0.0018 * Math.abs(u) ** 1.6 -
    0.00085 * Math.cos(2 * Math.PI * u)
  for (const upper of [true, false]) {
    w.shell(
      head,
      (u, v) => pigment(skin, upper ? 0x995660 : 0xcc7e80, 0.23 + 0.44 * (1 - v)),
      24,
      4,
      (s, v) => {
        const u = 2 * s - 1,
          x = mouthWidth * u,
          envelope = 1 - u * u
        const h = upper ? 0.008 + 0.003 * Math.sin(Math.abs(u) * Math.PI * 2) : -0.009
        const y = mouth(u) + v * h * envelope
        return [x, y, front(x, y) + 0.0018 + 0.0035 * Math.sin(Math.PI * v) * envelope]
      },
      true,
    )
  }
  w.shell(
    head,
    0x733f48,
    24,
    1,
    (s, v) => {
      const u = s * 2 - 1,
        x = mouthWidth * u,
        y = mouth(u) - v * 0.0024 * (1 - u * u)
      return [x, y, front(x, y) + 0.003]
    },
    true,
  )
  if (grin)
    w.shell(
      head,
      0xffe5cb,
      16,
      1,
      (s, v) => {
        const u = s * 1.86 - 0.86,
          x = mouthWidth * u,
          y = mouth(u) - v * 0.006 * (1 - u * u)
        return [x, y, front(x, y) + 0.005]
      },
      true,
    )
  coiffure(w, head, alias, hair, shine, length)
  return skin
}
