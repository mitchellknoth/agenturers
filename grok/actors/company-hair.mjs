import * as T from 'three'
import { leadLocks } from './lead-locks.mjs'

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
  const smith = alias === 'ironwright'
  const lead = scout || smith || alias === 'marshal' || alias === 'runekeeper'
  if (lead) leadLocks(brush, head, loose, alias)
  const mass =
    alias === 'runekeeper' ? 1.26 : long ? length * 1.32 : smith ? 0.126 : scout ? 0.19 : short ? 0.165 : 0.248
  // A single flowing mantle under the crown eliminates the gaps between
  // parallel strips at the nape. Its ends separate below the neckline.
  // The interior is a continuous scalloped hem. Only the free ends of a few
  // broad outer sections separate, so turning never opens a bald V at the nape.
  const count = long ? 7 : 6
  function mantle(u, t, reach, bend) {
    const a = 1.09 + u * (tau - 2.18)
    const sweep = Math.sin(t * 5.1 + a * 1.4) * t * (long ? 0.062 : 0.027)
    const spill = long ? T.MathUtils.smoothstep(t, 0.065, 0.68) : 0
    const radius = 0.149 + 0.052 * Math.sin(Math.PI * t * 0.77) + 0.005 * t
    // Gather the scout’s nape toward the tie, behind the raised jacket collar.
    const gather = scout ? 0.16 * Math.max(0, -Math.sin(a)) * t * t : 0
    return [
      (radius + (long ? 0.043 : 0.011) * t) * Math.sin(a + bend) + sweep + hand * 0.016 * t * t,
      mix(0.164, -reach, t),
      -0.009 - 0.018 * t - gather - spill * (0.10 + (alias === 'runekeeper' ? 0.52 : 0.19) * Math.sin(Math.PI * u)) + (radius + 0.022 * t) * Math.cos(a + bend),
    ]
  }
  if (smith) {
    // One fitted undercut runs from the forehead around the ear to the
    // nape. Its curved outline belongs to the head even when the quiff turns.
    grid(
      head,
      60,
      16,
      (u, t) => {
        const a = ((u % 1) - 0.5) * tau,
          q = Math.abs(a),
          back = (1 - Math.cos(a)) * 0.5
        const sideburn = 0.62 * Math.exp(-(((q - 1.16) / 0.23) ** 2))
        const earArch = 0.28 * Math.exp(-(((q - 1.61) / 0.25) ** 2))
        const lat = (1.25 + 1.45 * back + sideburn - earArch) * t
        const radius = Math.sin(lat) + 0.2 * T.MathUtils.smoothstep(lat, 1.9, 2.72)
        return [
          0.213 * radius * Math.sin(a),
          0.104 + 0.26 * Math.cos(lat),
          -0.002 + 0.204 * radius * Math.cos(a),
        ]
      },
      5,
      0.69,
      111,
    )
  } else {
    grid(
      short ? head : loose,
      24,
      10,
      (u, t) => {
        const rear = Math.sin(Math.PI * u)
        const reach = mass * (0.32 + 0.46 * rear + 0.036 * Math.sin(4 * Math.PI * u))
        const p = mantle(u, t, reach, hand * 0.12 * (1 - t))
        return [0.93 * p[0], p[1], p[2] * 0.94]
      },
      3,
      0.82,
      68,
    )
    for (let k = 0; k < count; k++) {
      grid(
        short ? head : loose,
        4,
        13,
        (u, t) => {
          const split = T.MathUtils.smoothstep(t, 0.33 + 0.13 * Math.sin(k), 1)
          const s = u + (0.34 + 0.23 * Math.sin(k * 2) - u) * split
          const span = (k + s) / count
          const reach = mass * (0.45 + 0.63 * Math.sin(Math.PI * span) + 0.1 * Math.sin(k * 1.9))
          const wave = (0.21 + 0.12 * Math.sin(span * tau)) * Math.sin(t * 4.5 + span * 5.8) * t
          const p = mantle(span, t, reach, hand * (0.12 * (1 - t) + wave))
          const ridge = Math.sin(Math.PI * u) * Math.sin(Math.PI * t) * 0.019
          const angle = 1.09 + span * (tau - 2.18)
          p[0] += ridge * Math.sin(angle)
          p[2] += ridge * Math.cos(angle) - (long ? 0.085 * t * t : 0)
          return p
        },
        1,
        0.95,
        52 + k,
      )
    }
  }
  // Face-framing sections start underneath the finished crown. The part
  // determines which cheek stays open and which receives the long taper.
  for (const side of [-1, 1]) {
    const s = side,
      dominant = s === hand
    for (let i = 0; i < (smith ? 0 : 2); i++) {
      const f = i,
        a = s * (1.1 + 0.27 * f)
      const end =
        scout && dominant ? 0.13 - 0.035 * f :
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
          [s * (0.215 + 0.031 * f), -0.016, 0.118 - 0.053 * f],
          [s * (0.235 + 0.04 * f), -end * 0.42, forward],
          [s * (0.18 + 0.115 * f), -end * 0.72, forward + 0.024 * f],
          [s * (0.233 + 0.047 * f), -end * (dominant ? 1 : 0.78), forward + 0.03],
        ],
        0.052 - 0.029 * f,
        1 - 0.055 * i,
        // The shorter under-lock settles closer to the cheek. Both roots
        // stay attached above the ear while the longer sweep follows a turn.
        (t) => Math.min(1, 0.34 + end * 0.57) * t ** (1.25 + 0.25 * i),
      )
    }
  }
  // Tufts turn off the surface late. Their roots follow the same crown
  // parametrization, avoiding the previous crisscross of unrelated sheets.
  const sprays =
    lead ? [] : short ? [-2.32, -1.55, -1.2, 1.49, 1.91, 2.38] : [-1.71, 1.58]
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
      tip[1] - 0.064 + 0.022 * Math.sin(i * 1.83),
      tip[2] - 0.038,
    ])
    ribbon(head, path, short ? 0.03 : 0.038, 0.96)
  })
  if (smith) {
    // Rolled forelock over a close-cut temple. The off-centre crest curls
    // backwards, leaving a single falling lock to cut across the brow.
    const wave = [
      [
        [0.128, 0.278, 0.095],
        [0.1, 0.337, 0.118],
        [0.034, 0.363, 0.155],
        [-0.04, 0.323, 0.185],
        [-0.097, 0.247, 0.2],
        [-0.14, 0.184, 0.182],
        [-0.138, 0.134, 0.171],
      ],
      [
        [0.111, 0.298, 0.037],
        [0.069, 0.363, 0.064],
        [-0.015, 0.383, 0.099],
        [-0.09, 0.338, 0.12],
        [-0.157, 0.279, 0.094],
        [-0.217, 0.269, 0.058],
      ],
      [
        [0.103, 0.276, -0.056],
        [0.05, 0.347, -0.049],
        [-0.026, 0.374, -0.035],
        [-0.097, 0.345, -0.053],
        [-0.177, 0.329, -0.075],
      ],
      [
        [0.078, 0.308, 0.094],
        [0.048, 0.348, 0.139],
        [-0.037, 0.329, 0.186],
        [-0.096, 0.256, 0.207],
        [-0.153, 0.185, 0.175],
        [-0.175, 0.142, 0.14],
      ],
    ]
    wave.forEach((path, i) => ribbon(head, path, [0.053, 0.049, 0.038, 0.023][i], 1.06 + 0.03 * i))
  }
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
  const offsets = scout ? [-0.11, -0.038] : lead
    ? []
    : alias === 'runekeeper'
      ? [-0.133, -0.013, 0.13]
      : alias === 'glasswing'
        ? [-0.145, -0.097, 0.105]
        : [-0.127, -0.064, 0.005, 0.091]
  offsets.forEach((tip, i) => {
    const x = tip * hand,
      rootX = x + hand * (0.048 + 0.017 * Math.sin(i)),
      endY = (short ? 0.081 : alias === 'runekeeper' ? 0.083 : 0.103) + 0.012 * Math.sin(1.82 * i)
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
  // Feathered sections sweep down the rear quarter of the skull. Each
  // approaches the nape on a different tangent and separates below the ear.
  if (!lead) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const azimuth = side * (1.22 + 0.53 * i)
        const path = []
        for (let j = 0; j <= 6; j++) {
          const t = j / 6
          const p = surface(uFor(azimuth - hand * (1 - t) * 0.46), 0.27 + t * 0.61)
          p[0] *= 1.025
          p[2] *= 1.025
          path.push(p)
        }
        const [x, y, z] = path.at(-1)
        const fall = (short ? 0.09 : alias === 'marshal' ? 0.23 : 0.17) + 0.032 * Math.sin(i * 3)
        path.push([x + side * 0.026, y - fall * 0.43, z - 0.024],
          [x + side * (0.02 + 0.018 * i), y - fall, z - 0.057])
        ribbon(loose, path, 0.037 - 0.005 * i, 0.93 + 0.045 * i)
      }
    }
  }
  for (const s of smith ? [] : [-1, 1]) {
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
            [-0.223, 0.358, -0.097],
            [-0.32, 0.363, -0.133],
            [-0.404, 0.193, -0.237],
            [-0.411, -0.035, -0.354],
            [-0.463, -0.296, -0.465],
            [-0.558, -0.501, -0.525],
          ]
    pony(brush, bun ? head : loose, knots, bun ? 0.117 : lowTail ? 0.077 : 0.094, bun, !lowTail)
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
        (1 + 0.037 * Math.sin(3 * u * tau))
      return p
        .clone()
        .addScaledVector(side, r * Math.cos(a))
        .addScaledVector(normal, r * (bun ? 0.9 : 0.64) * Math.sin(a))
        .toArray()
    },
    bun ? 5 : 3,
    1.05,
    82,
    !bun && flyaways ? (t) => t : undefined,
  )
  if (!bun && flyaways) {
    // Three unequal tips continue the flattened sweep. Their arc coordinates
    // match the body at the attachment so the strands follow it in a turn.
    for (let i = 0; i < 3; i++) {
      const start = 0.19 + i * 0.087
      const arc = (t) => start + (1 - start) * t
      const flex = (t) => arc(t) - i * 0.055 * t * t
      brush.grid(
        joint,
        3,
        12,
        (u, t) => {
          const at = arc(t),
            frame = frames[Math.round(at * rows)]
          const a = 0.68 + i * 2.06 + 1.78 * at
          const r = width * Math.sin(Math.PI * at ** 0.72) ** 0.59
          return curve
            .getPoint(at)
            .addScaledVector(
              frame.side,
              r * Math.cos(a) + (0.060 - 0.013 * i) * Math.sin(t * Math.PI) * (2 * u - 1),
            )
            .addScaledVector(frame.normal, r * 0.64 * Math.sin(a) + (i === 2 ? 0.046 : 0.019) * Math.sin(t * Math.PI))
            .add(
              new T.Vector3((i - 0.8) * 0.12 * Math.sin(Math.PI * t), (-0.088 + 0.077 * i) * t * t, (0.07 - 0.083 * i) * t * t),
            )
            .toArray()
        },
        1,
        i === 0 ? 1.04 : 0.91,
        96 + i,
        flex,
      )
    }
  }
}
