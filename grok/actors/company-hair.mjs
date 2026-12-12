import * as T from 'three'

const tau = Math.PI * 2
const uFor = (a) => (a + Math.PI) / tau
const mix = (a, b, t) => a + (b - a) * t
const longHair = new Set(['runekeeper', 'glasswing', 'goldveil', 'oathkeeper', 'astrolabe', 'thorn'])
const cropped = new Set(['ironwright', 'watchtower', 'aegis', 'herald'])

export function dressHair(brush, head, loose, alias, surface, hand, length) {
  const { grid, ribbon } = brush
  const long = longHair.has(alias),
    short = cropped.has(alias),
    scout = alias === 'pathfinder'
  const mass = alias === 'runekeeper' ? 1.26 : long ? length * 1.32 : short ? 0.13 : 0.215
  // A single flowing mantle under the crown eliminates the gaps between
  // parallel strips at the nape. Its ends separate below the neckline.
  const count = long ? 12 : 10
  for (let k = 0; k < count; k++)
    grid(
      short ? head : loose,
      4,
      13,
      (u, t) => {
        const narrow = Math.max(0, (t - 0.67) / 0.33) ** 1.6
        const s = u + (0.47 - u) * narrow
        const a = 1.12 + ((k + s) / count) * (tau - 2.24)
        const end = mass * (0.85 + 0.12 * Math.cos(3 * a) + narrow * (0.18 + 0.1 * Math.sin(2 * k)))
        const y = mix(0.165, -end, t)
        const bend =
          (long ? 0.16 : 0.21) * Math.sin(Math.PI * t * 1.62 + a * 0.72) * t + hand * 0.18 * (1 - t)
        // Start inside the covered dome. At .165 high a full-width horizontal
        // ring would cut a straight line across the visible rear crown.
        const radius = 0.146 + 0.053 * Math.sin(Math.PI * t * 0.72) + 0.012 * t
        return [
          (radius + (long ? 0.04 : 0.014) * t) * Math.sin(a + bend) + hand * 0.025 * t * t,
          y,
          -0.008 - 0.015 * t + (radius + 0.026 * t) * Math.cos(a + bend),
        ]
      },
      1,
      0.93,
      52 + k,
    )
  // Face-framing sections start underneath the finished crown. The part
  // determines which cheek stays open and which receives the long taper.
  for (const side of [-1, 1]) {
    const s = side,
      dominant = s === hand
    for (let i = 0; i < 3; i++) {
      const f = i / 2,
        a = s * (1.1 + 0.27 * f)
      const end =
        alias === 'runekeeper'
          ? 1.22 - 0.27 * f
          : alias === 'glasswing'
            ? 0.64 - 0.23 * f
            : alias === 'goldveil'
              ? 0.55 - 0.16 * f
              : short
                ? 0.088 + 0.045 * f
                : 0.21 - 0.04 * f
      const forward = alias === 'astrolabe' ? 0.153 : long ? 0.273 : short ? 0.081 : 0.137
      ribbon(
        loose,
        [
          surface(uFor(a), 0.63),
          [s * (0.173 + 0.019 * f), 0.185, 0.096 - 0.049 * f],
          [s * (0.195 + 0.014 * f), 0.081, 0.12 - 0.034 * f],
          [s * (0.179 + 0.047 * f), -0.016, 0.118 - 0.053 * f],
          [s * (0.198 + 0.055 * f), -end * 0.48, forward],
          [s * (0.209 + 0.075 * f), -end * 0.79, forward + 0.024 * f],
          [s * (0.151 + 0.126 * f), -end * (dominant ? 1 : 0.78), forward + 0.03],
        ],
        0.041 - 0.009 * f,
        1 - 0.055 * i,
      )
    }
  }
  // Tufts turn off the surface late. Their roots follow the same crown
  // parametrization, avoiding the previous crisscross of unrelated sheets.
  const sprays =
    alias === 'marshal'
      ? [-2.21, -1.83, -1.39, 1.24, 1.59, 2.08, 2.66]
      : short
        ? [-2.32, -1.55, -1.2, 1.49, 1.91, 2.38]
        : [-1.71, 1.58]
  sprays.forEach((a, i) => {
    const sign = Math.sign(a),
      kick = (short ? 0.054 : 0.07) * (1 + 0.22 * Math.sin(i * 2))
    const path = []
    for (let j = 0; j <= 5; j++) {
      const t = j / 5,
        pt = surface(uFor(a - 0.27 * hand * (1 - t)), 0.3 + 0.63 * t)
      const peel = t ** 1.85
      pt[0] += sign * kick * peel
      pt[1] += 0.016 + 0.033 * peel
      pt[2] += 0.006 * Math.cos(a)
      path.push(pt)
    }
    const tip = path.at(-1)
    path.push([
      tip[0] + sign * kick * 0.85,
      tip[1] + 0.022 * Math.sin(i * 1.83) - 0.007,
      tip[2] - 0.038,
    ])
    ribbon(head, path, short ? 0.03 : 0.038, 0.96)
  })
  if (alias === 'watchtower' || alias === 'herald' || alias === 'aegis' || alias === 'astrolabe') {
    const sweep = alias === 'watchtower' ? -1 : hand
    for (let i = 0; i < 4; i++) {
      const f = i / 3
      ribbon(
        head,
        [
          [sweep * (0.05 + 0.016 * f), 0.317, -0.041],
          [sweep * (0.104 + 0.026 * f), 0.33 - 0.031 * f, 0.055 - 0.063 * f],
          [sweep * (0.157 + 0.028 * f), 0.285 - 0.034 * f, 0.096 - 0.074 * f],
          [sweep * (0.197 + 0.033 * f), 0.215 + 0.017 * f, 0.068 - 0.084 * f],
          [sweep * (0.245 + 0.016 * f), 0.194 + 0.054 * f, 0.039 - 0.076 * f],
        ],
        0.033 - f * 0.01,
        1.02,
      )
    }
  }
  if (alias === 'goldveil' || alias === 'oathkeeper') {
    for (const s of alias === 'goldveil' ? [1] : [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const path = []
        for (let i = 0; i <= 27; i++) {
          const t = i / 27,
            a = t * 18 + (j * tau) / 3
          path.push([
            s * (0.167 + 0.047 * Math.sin(Math.PI * t) + 0.02 * Math.cos(a)),
            0.11 - t * (alias === 'goldveil' ? 0.65 : 0.48),
            0.092 + 0.122 * t + 0.02 * Math.sin(a),
          ])
        }
        ribbon(loose, path, 0.021, 0.77 + 0.17 * j)
      }
    }
  }
  // Smaller under-fringe strokes follow the skull until they clear the
  // edge of the primary sections. Their endpoints break up the brow line.
  const faceZ = (x, y) =>
    0.207 * Math.sqrt(Math.max(0.04, 1 - (x / 0.216) ** 2 - ((y - 0.108) / 0.262) ** 2)) - 0.008
  const offsets =
    alias === 'runekeeper'
      ? [-0.121, -0.073, -0.011, 0.048, 0.108]
      : alias === 'glasswing'
        ? [-0.145, -0.097, 0.105]
        : [-0.127, -0.064, 0.005, 0.091]
  offsets.forEach((tip, i) => {
    const x = tip * hand,
      rootX = x + hand * (0.048 + 0.017 * Math.sin(i)),
      endY = (short ? 0.081 : alias === 'runekeeper' ? 0.083 : 0.073) + 0.028 * Math.sin(1.82 * i)
    function at(x, y, lift) {
      return [x, y, faceZ(x, y) + lift]
    }
    ribbon(
      head,
      [
        at(rootX, 0.237, -0.006),
        at(mix(rootX, x, 0.19), 0.211, -0.002),
        at(x + hand * 0.025, 0.174, 0.008),
        at(x + hand * 0.008, 0.123, 0.011),
        at(x - hand * 0.021, endY, 0.008),
      ],
      0.019 + 0.006 * Math.cos(i * 1.8),
      1.015,
    )
  })
  if (alias === 'marshal' || alias === 'ironwright' || alias === 'watchtower' || alias === 'thorn') {
    const smith = alias === 'ironwright',
      dir = alias === 'thorn' ? -1 : 1
    // Low broad roots under the whorl, sweeping up and out on a tangent.
    for (let i = 0; i < 7; i++) {
      const side = (i < 3 ? -1 : 1) * dir,
        f = i < 3 ? i / 3 : (i - 3) / 4
      const spread = smith ? 0.025 : 0.052
      const y = (alias === 'watchtower' ? 0.323 : alias === 'thorn' ? 0.296 : 0.346) - 0.128 * f
      ribbon(
        head,
        [
          [side * (0.035 + 0.049 * f), y - 0.027, -0.075],
          [side * (0.07 + 0.067 * f), y + 0.016, -0.008],
          [side * (0.113 + 0.062 * f), y + 0.03, 0.017 - 0.055 * f],
          [side * (0.155 + 0.061 * f), y + 0.013, 0.024 - 0.083 * f],
          [
            side * (0.175 + 0.06 * f + spread),
            y + (smith ? 0.019 : -0.006) + 0.017 * Math.cos(2 * i),
            -0.014 - 0.101 * f,
          ],
        ],
        0.028 + 0.007 * Math.sin(i),
        1.04 - 0.06 * (i % 3),
      )
    }
  }
  const sidePart = hand * 0.065
  ribbon(
    head,
    [
      [sidePart * 0.4, 0.34, -0.059],
      [sidePart, 0.369, -0.076],
      [sidePart + 0.049, 0.39, -0.043],
      [sidePart + 0.095, 0.379, 0.015],
      [sidePart + 0.115, 0.344, 0.048],
    ],
    0.0035,
    1.12,
  )
  for (const s of [-1, 1]) {
    ribbon(
      loose,
      [
        surface(uFor(s * 1.32), 0.76),
        [s * 0.204, 0.132, 0.098],
        [s * 0.214, 0.037, 0.115],
        [s * 0.201, -0.046, 0.131],
        [s * 0.228, -0.139, 0.139],
      ],
      0.005,
      1.04,
    )
  }
  if (scout || alias === 'augur' || alias === 'thorn') {
    const bun = alias === 'augur',
      lowTail = alias === 'thorn'
    // Swept tube around a bent centerline, with one shared cross-section
    // per row. A ponytail cannot open when the head is viewed end-on.
    const knots = lowTail
      ? [
          [0.04, 0.17, -0.15],
          [0.134, 0.144, -0.174],
          [0.201, 0.044, -0.187],
          [0.239, -0.164, -0.125],
          [0.202, -0.369, -0.031],
          [0.275, -0.511, 0.081],
        ]
      : bun
        ? [
            [-0.137, 0.246, -0.112],
            [-0.184, 0.278, -0.155],
            [-0.227, 0.245, -0.179],
          ]
        : [
            [-0.071, 0.251, -0.06],
            [-0.146, 0.294, -0.087],
            [-0.218, 0.32, -0.097],
            [-0.267, 0.286, -0.087],
            [-0.303, 0.145, -0.052],
            [-0.282, -0.023, 0.027],
            [-0.324, -0.193, 0.069],
            [-0.373, -0.304, 0.098],
          ]
    pony(brush, bun ? head : loose, knots, bun ? 0.117 : lowTail ? 0.077 : 0.07, bun, !lowTail)
  }
  if (alias === 'astrolabe') {
    for (let j = 0; j < 3; j++) {
      const path = []
      for (let i = 0; i <= 24; i++) {
        const t = i / 24,
          a = (j * tau) / 3 + t * 14
        path.push([
          -0.178 - 0.086 * Math.sin(Math.PI * t) + 0.018 * Math.cos(a),
          0.08 - 0.59 * t,
          0.04 + 0.16 * t + 0.018 * Math.sin(a),
        ])
      }
      ribbon(loose, path, 0.02, 0.86 + 0.1 * j)
    }
  }
  if (['goldveil', 'oathkeeper', 'runekeeper', 'pathfinder'].includes(alias)) {
    // Coiled gold thread follows one temple, aligned to the scalp sweep.
    for (let j = 0; j < 3; j++) {
      const path = []
      for (let i = 0; i <= 21; i++) {
        const t = i / 21,
          phase = t * 18 + (j * tau) / 3
        const p = surface(uFor(hand * (0.52 + 0.86 * t) + 0.026 * Math.sin(phase)), 0.54 + 0.33 * t)
        p[0] += hand * (0.006 + 0.004 * Math.cos(phase))
        p[2] += 0.009 + 0.005 * Math.cos(phase)
        path.push(p)
      }
      ribbon(head, path, 0.009, j === 0 ? 0.73 : 1.12)
    }
  }
}

function pony(brush, joint, knots, width, bun, flyaways) {
  const curve = new T.CatmullRomCurve3(knots.map((p) => new T.Vector3(...p)))
  const rows = bun ? 17 : 26
  const frames = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows,
      tangent = curve.getTangent(t)
    const side = tangent
      .clone()
      .cross(new T.Vector3(0, 0, 1))
      .normalize()
    return { p: curve.getPoint(t), side, normal: side.clone().cross(tangent).normalize() }
  })
  brush.grid(
    joint,
    32,
    rows,
    (u, t) => {
      const { p, side, normal } = frames[Math.round(t * rows)]
      const a = tau * u + (bun ? 4.6 : 1.78) * t
      const r =
        width *
        Math.sin(Math.PI * t ** (bun ? 0.92 : 0.72)) ** (bun ? 0.63 : 0.59) *
        (1 + 0.065 * Math.sin(8 * u * tau))
      return p
        .clone()
        .addScaledVector(side, r * Math.cos(a))
        .addScaledVector(normal, r * 0.9 * Math.sin(a))
        .toArray()
    },
    8,
    1.05,
    82,
  )
  if (!bun && flyaways)
    for (let i = 0; i < 2; i++) {
      const path = []
      for (let j = 0; j < 7; j++) {
        const t = 0.39 + j * 0.1,
          frame = frames[Math.round(t * rows)]
        const a = 1.1 + i * 2.0 + 1.78 * t
        const radius = width * Math.sin(Math.PI * t ** 0.72) ** 0.59 * (0.83 + 0.48 * t)
        const p = frame.p
          .clone()
          .addScaledVector(frame.side, radius * Math.cos(a))
          .addScaledVector(frame.normal, 0.88 * radius * Math.sin(a))
        if (j > 3) p.x -= (j - 3) ** 2 * 0.003
        path.push(p.toArray())
      }
      brush.ribbon(joint, path, 0.009, 1.09)
    }
}
