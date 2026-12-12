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
        .lerp(
          highlight,
          0.018 + 0.28 * Math.sin((0.09 + 0.82 * t) * Math.PI) ** 4 * (1 - Math.abs(u * 2 - 1)),
        )
        .getHex(),
    3,
    7,
    (u, t) => at(t, u * 2 - 1),
    true,
  )
  w.shell(
    bone,
    new T.Color(hair).lerp(new T.Color(shine), 0.68).getHex(),
    1,
    5,
    (u, t) => {
      const p = at(0.18 + t * 0.47, -0.48 + 0.17 * t + u * 0.12 * Math.sin(t * Math.PI))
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
  // Sculpt the jaw and cheeks beneath the common hair and equipment sockets.
  // Sample those same contours for the eye paint, brows and lips.
  const cheekWidth = kind === 'warden' ? 1.08 : kind === 'seer' ? 0.95 : 1.0
  const contour = (y) => {
    const [w, d] = radii(y)
    const lower = 1 - T.MathUtils.smoothstep(y, -0.12, 0.1)
    return [w * (1 + (cheekWidth - 1 + 0.035 * sweep) * lower), d * (1 + 0.04 * lower)]
  }
  const front = (x, y) => {
    const [w, d] = contour(y)
    return d * Math.sqrt(Math.max(0.045, 1 - (x / w) ** 2))
  }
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
      const socket = Math.exp(-((a - 0.49) ** 2 / 0.085 + (y - 0.109) ** 2 / 0.00058))
      const jaw = Math.exp(-((a - 0.95) ** 2 / 0.35 + (y + 0.084) ** 2 / 0.006))
      const hairline = Math.max(0, Math.min(1, (y - 0.129) / 0.14))
      return tint
        .setHex(skin)
        .lerp(rose, cheek * 0.39)
        .lerp(shade, hairline * 0.28 + 0.12 * (1 - v) ** 3 + 0.23 * socket + 0.13 * jaw)
        .getHex()
    },
    36,
    24,
    (u, v) => {
      const y = -0.16 + 0.51 * v,
        [x, z] = contour(y)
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
        y = 0.079 + (kind === 'ranger' ? 0.015 : 0.01) * u + v * (kind === 'seer' ? 0.034 : 0.029)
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
  const nose = [0, 0.002, 0.207]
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
      const y = -0.061 + (0.003 + 0.002 * sweep) * u * u - (1 - u * u) * v * 0.008
      return lip(0.052 * u, y, 0.005 + 0.004 * Math.sin(Math.PI * v))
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
    30,
    13,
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
  // Two fans diverge at the part, follow the crown and break at different
  // lengths. Outer wisps cross the contour and retain the head's dark outline.
  const part = -0.057 * sweep
  for (const side of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const f = j / 6
      const angle = side * (0.18 + f * 1.8) + sweep * 0.18
      const sx = Math.sin(angle),
        cz = Math.cos(angle)
      const temple = f > 0.64
      const endY = temple
        ? 0.1 - (f - 0.64) * 0.52 - length * 0.11
        : 0.148 + 0.04 * Math.sin(j * 2.64 + sweep) + (side * sweep < 0 ? 0.026 : -0.018)
      const tipX = temple
        ? sx * (0.225 + 0.052 * f) + 0.024 * sweep
        : sx * (0.19 + 0.018 * f) + side * 0.03
      const tipZ = temple ? cz * 0.2 + 0.044 : cz * 0.2 + 0.027
      lock(
        w,
        head,
        [
          [part + 0.024 * sx, 0.358 + 0.014 * (1 - f), -0.074 + 0.027 * cz],
          [part * 0.64 + sx * 0.118, 0.365 - 0.03 * f, 0.064 + 0.042 * cz],
          [sx * 0.189, 0.307 - 0.037 * f, 0.185 * cz + 0.033],
          [sx * 0.222, 0.235 - 0.049 * f, 0.201 * cz + 0.03],
          [tipX, endY, tipZ],
        ],
        0.047 - 0.012 * f,
        hair,
        shine,
        angle,
      )
    }
    // Short wisps over the ear sweep against the longer lower layer.
    for (let j = 0; j < 3; j++) {
      const z = 0.105 - j * 0.069
      lock(
        w,
        tresses,
        [
          [side * 0.153, 0.273, z * 0.46],
          [side * 0.22, 0.202, z + 0.016],
          [side * (0.239 + 0.008 * j), 0.1, z - 0.003],
          [side * (0.264 + 0.023 * j), 0.028 + 0.041 * j, z - 0.069],
        ],
        0.028,
        hair,
        shine,
        side * 1.32,
      )
    }
  }
  for (let j = 0; j < 8; j++) {
    const a = 1.68 + j * 0.41
    const x = Math.sin(a),
      z = Math.cos(a)
    lock(
      w,
      tresses,
      [
        [part * 0.63, 0.357, -0.034],
        [x * 0.115, 0.354, z * 0.103],
        [x * 0.202, 0.277, z * 0.173],
        [x * 0.232, 0.169, z * 0.212],
        [
          x * 0.248 + sweep * 0.051,
          0.03 - length * 0.26 + 0.051 * Math.sin(j * 1.8),
          z * 0.217 - 0.038,
        ],
      ],
      0.046,
      hair,
      shine,
      a,
    )
  }
  // A short reverse sweep lifts the part away from the scalp silhouette.
  // Framing locks separate again below the cheek at different lengths.
  const dir = Math.sign(sweep)
  for (let i = 0; i < 3; i++) {
    lock(
      w,
      head,
      [
        [part - dir * 0.065, 0.349, -0.081 + i * 0.017],
        [part + dir * (0.016 + i * 0.014), 0.39 + i * 0.007, 0.022],
        [part + dir * (0.104 + i * 0.024), 0.329, 0.126 - i * 0.014],
        [part + dir * (0.122 + i * 0.038), 0.24 - i * 0.015, 0.193 - i * 0.02],
        [part + dir * (0.093 + i * 0.057), 0.114 + i * 0.024, 0.214 - i * 0.021],
      ],
      0.035 - i * 0.004,
      hair,
      shine,
      dir * 0.35,
    )
  }
  for (const side of [-1, 1]) {
    const x = side * 0.204
    lock(
      w,
      tresses,
      [
        [x * 0.87, 0.226, 0.115],
        [x, 0.158, 0.135],
        [x * 1.08, 0.064, 0.138],
        [x * 0.96, -0.049, 0.158],
        [x * 1.13 + dir * 0.032, -0.105 - length * 0.19, 0.144],
      ],
      0.025,
      hair,
      shine,
      side * 0.94,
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
