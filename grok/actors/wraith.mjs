// The split porcelain face sits inside a folded night-moth hood. The two
// orbital rims are open geometry: the lights are recessed inside the sockets.
import { CatmullRomCurve3, Color, MathUtils, Vector3 } from 'three'
import { joint } from './forge.mjs'

const pi = Math.PI,
  tau = 2 * pi
const { lerp } = MathUtils
const shade = new Color()
const tint = new Color()
const mix = (a, b, t) => shade.setHex(a).lerp(tint.setHex(b), t).getHex()
function section(f, bone, color, rings, n = 18, pleat = 0, textile = true) {
  f.shell(
    bone,
    color,
    n,
    rings.length - 1,
    (u, t) => {
      const [y, w, d, x = 0, z = 0] = rings[Math.round(t * (rings.length - 1))]
      const a = tau * u
      const r = 1 + pleat * Math.cos(5 * a + 1.8 * t)
      return [x + r * w * Math.sin(a), y, z + r * d * Math.cos(a)]
    },
    textile,
  )
}

function porcelain(f, head, c, great) {
  const ivory = mix(0xc1cdca, c.trim, great ? 0.36 : 0.18)
  // Trace one cheek from the temple, over its brow, along the bridge
  // and under the chin. A smaller almond cut leaves an actual opening.
  const rim = new CatmullRomCurve3(
    [
      [0.195, 0.132, -0.058],
      [0.22, 0.219, -0.077],
      [0.151, 0.256, -0.032],
      [0.076, 0.231, 0.002],
      [0.009, 0.196, 0.019],
      [0.009, 0.099, 0.036],
      [0.019, 0.015, 0.047],
      [0.009, -0.099, 0.011],
      [0.045, -0.151, -0.006],
      [0.128, -0.048, -0.016],
      [0.181, 0.024, -0.044],
    ].map((p) => new Vector3(...p)),
    true,
  )
  const faceZ = 0.215
  for (const s of [-1, 1]) {
    const eye = (u) => {
      const a = tau * u
      const x = 0.103 + 0.077 * Math.cos(a)
      const y =
        0.112 + 0.043 * Math.cos(a) + 0.041 * Math.sin(a) * (0.7 + 0.3 * Math.abs(Math.sin(a)))
      return [x, y, 0.011 - 0.033 * (x / 0.18) ** 2]
    }
    f.shell(
      head,
      (u, t) => mix(0x526e7d, ivory, 0.24 + 0.72 * t + 0.04 * Math.sin(u * tau)),
      28,
      4,
      (u, t) => {
        const q = rim.getPoint(u),
          [x, y, z] = eye(u)
        return [
          s * lerp(x, q.x, t),
          lerp(y, q.y, t),
          faceZ + lerp(z, q.z, t) + 0.013 * Math.sin(pi * t),
        ]
      },
    )
    f.shell(head, 0x293c4c, 28, 1, (u, t) => {
      const [x, y, z] = eye(u)
      return [s * x, y, faceZ + z - 0.018 * t]
    })
    f.gem(head, c.rune, [s * 0.097, 0.111, 0.208], [0.031, 0.02, 0.01], [0, 0, s * 0.46], true)
    // A fine ceramic lower lid and a shaded cheek ridge give the mask
    // a watchful, downturned expression under the high outer brow.
    const cheek = (u, t) => {
      const x = 0.039 + 0.121 * t
      return [
        s * x,
        0.055 + 0.08 * t - 0.046 * Math.sin(pi * t) - 0.026 * u * Math.sin(pi * t),
        0.246 - 0.081 * t * t + 0.006 * Math.sin(pi * u),
      ]
    }
    f.shell(head, (u, t) => mix(c.steel, ivory, 0.27 + 0.39 * (1 - u)), 3, 10, cheek)
    // Swept crest and an inner, turned edge. Its tip folds back in
    // profile rather than forming a pair of flat frontal horns.
    const wing = (u, t) => {
      const width = (0.065 + 0.051 * Math.sin(pi * t)) * (1 - t * 0.96)
      return [
        s * (0.161 + 0.119 * t + 0.042 * Math.sin(pi * t) + (u - 0.5) * width),
        0.015 + 0.39 * t - 0.043 * Math.sin(pi * u) * (1 - t),
        0.15 - 0.24 * t * t + 0.043 * Math.sin(pi * u),
      ]
    }
    f.shell(
      head,
      (u, t) => mix(c.cloth, c.steel, 0.19 + 0.54 * Math.sin(pi * u) + 0.2 * t),
      7,
      9,
      wing,
      true,
    )
    f.shell(head, ivory, 2, 10, (u, t) => {
      const [x, y, z] = wing(0.1 + 0.135 * u, t)
      return [x, y, z + 0.003]
    })
  }
  f.plate(
    head,
    c.trim,
    [
      [0, 0.21],
      [0.034, 0.115],
      [0.019, 0.036],
      [0, 0.003],
      [-0.019, 0.036],
      [-0.034, 0.115],
    ],
    0.244,
    0.034,
  )
  f.plate(
    head,
    0x333847,
    [
      [-0.041, -0.036],
      [0, -0.026],
      [0.043, -0.038],
      [0.006, -0.05],
    ],
    0.24,
    0.003,
  )
  section(
    f,
    head,
    c.iron,
    [
      [0.28, 0.04, 0.06, 0, -0.014],
      [0.225, 0.169, 0.133],
      [0.124, 0.183, 0.159],
      [0.016, 0.144, 0.141],
      [-0.117, 0.068, 0.086],
    ],
    20,
  )
}

function shroud(f, chest, wake, c, great) {
  const pearl = mix(c.trim, 0xadbdc2, 0.45)
  section(
    f,
    chest,
    (u, t) => mix(c.iron, c.cloth, 0.28 + 0.42 * Math.cos(tau * u + 0.6) ** 2 + 0.15 * t),
    [
      [0.701, 0.095, 0.088],
      [0.6, 0.183, 0.138],
      [0.494, 0.276, 0.17],
      [0.341, 0.232, 0.164],
      [0.16, 0.135, 0.118],
      [0.004, 0.108, 0.101],
      [-0.21, 0.132, 0.12, -0.017],
      [-0.405, 0.089, 0.076, -0.04],
      [-0.57, 0.028, 0.032, -0.028],
      [-0.62, 0.009, 0.012, 0.004],
    ],
    22,
    0.055,
  )
  for (const s of [-1, 1]) {
    // Bias-cut laps spiral off the rib cage and separate into curved
    // streamers. Leave daylight below the waist around the narrow core.
    const lap = (u, t) => {
      const a =
        s *
        (0.05 +
          1.21 * t +
          0.52 * Math.sin(pi * t) +
          (u - 0.5) * (1.85 - 0.7 * t) * (1 - 0.88 * t ** 3))
      const r = 0.22 - 0.083 * Math.sin(pi * t) + 0.14 * t * t
      return [
        (r + 0.018 * Math.sin(pi * u)) * Math.sin(a) + s * 0.038 * t * t,
        0.54 - (s === 1 ? 1.22 : 1.42) * t - 0.09 * Math.sin(pi * u) * t * t,
        (r * 0.77 + 0.03 * Math.sin(pi * u)) * Math.cos(a) - 0.061 * t * t,
      ]
    }
    f.shell(
      chest,
      (u, t) => mix(c.cloth, c.steel, 0.11 + 0.64 * Math.sin(pi * u) ** 2 + 0.12 * t),
      9,
      12,
      lap,
      true,
    )
    // The lap folds open at the hip. Its broad, curved reverse reads
    // as silk at a distance; the seam holds along the underturn.
    const fold = (u, t) => {
      const curve = 0.33 + 0.15 * Math.sin(1.45 * pi * t)
      const spread = 0.46 * Math.sin(pi * t) ** 0.62
      const [x, y, z] = lap(curve + spread * u, 0.17 + 0.78 * t)
      const rise = 0.009 + 0.014 * Math.sin(pi * u) * Math.sin(pi * t)
      return [x + s * rise, y + 0.011 * u * Math.sin(pi * t), z + 0.009]
    }
    f.shell(
      chest,
      (u, t) => mix(c.steel, pearl, 0.24 + 0.56 * Math.sin(pi * u) + 0.12 * t),
      5,
      12,
      fold,
      true,
    )
    // A second fold hides behind the slit until the spirit leans into contact.
    const under = (u, t) => [
      s * (0.062 + 0.091 * t + (u - 0.5) * (0.19 - 0.15 * t)),
      0.12 - 0.97 * t + 0.11 * Math.sin(pi * u) * t * t,
      -0.055 - 0.16 * t + 0.032 * Math.cos(pi * u),
    ]
    f.shell(
      chest,
      (u, t) => mix(c.cloth, c.trim, 0.09 + 0.39 * Math.sin(pi * u) * (1 - 0.5 * t)),
      5,
      9,
      under,
      true,
    )
    f.shell(chest, pearl, 1, 12, (u, t) => {
      const [x, y, z] = lap(0.13 + 0.07 * u, t)
      return [x + 0.003 * s, y, z + 0.004]
    })
    // Lateral veil starts as a scalloped shoulder sail, then streams
    // behind the body. The outer turn exposes its paler lining.
    const sail = (u, t) => {
      const width = (0.2 + 0.12 * Math.sin(pi * t)) * (1 - t * t)
      return [
        s *
          (0.22 +
            0.11 * Math.sin(1.4 * pi * t) +
            0.15 * t * t +
            (u - 0.5) * width +
            (great ? (0.6278 - 0.37 - 0.11 * Math.sin(1.4 * pi)) * t ** 3 : 0.065 * t * t)),
        0.035 - 1.35 * t - 0.16 * Math.sin(pi * u) * t * t + 0.071 * u * (1 - t),
        -0.018 -
          (great ? 0.22 : 0.38) * t +
          0.101 * u -
          0.066 * Math.sin(2 * pi * t) +
          0.036 * Math.cos(tau * u + 1.9 * t),
      ]
    }
    f.shell(
      wake,
      (u, t) => mix(c.cloth, c.steel, 0.2 + 0.4 * u + 0.14 * Math.cos(tau * u + 1.9 * t)),
      7,
      12,
      sail,
      true,
    )
    f.shell(
      wake,
      mix(c.trim, c.steel, 0.48),
      1,
      12,
      (u, t) => {
        const [x, y, z] = sail(0.77 + 0.12 * u, t)
        return [x + 0.003 * s * (1 - t), y, z + 0.005]
      },
      true,
    )
    // Collar wings are built into the fabric over the clavicle. Their
    // axis sweeps around the neck to remain readable from the side.
    f.shell(
      chest,
      (u, t) => mix(c.iron, pearl, 0.32 + 0.46 * (1 - t)),
      12,
      3,
      (u, t) => {
        const a = s * (0.065 + 2 * u)
        return [
          (0.091 + 0.195 * t) * Math.sin(a),
          0.631 - 0.31 * t + 0.19 * t * Math.sin(pi * u),
          (0.09 + 0.108 * t) * Math.cos(a),
        ]
      },
    )
  }
  // Three nested clavicle feathers form a gorget. The upper swept pair
  // rises over the shoulders and the open inner edge frames the throat.
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const feather = (u, t) => {
        const width = (0.035 + 0.019 * k) * Math.sin(pi * t) ** 0.75
        return [
          s * (0.034 + (0.254 - 0.041 * k) * t),
          0.52 - 0.079 * k + 0.11 * t + 0.08 * t * t + width * (2 * u - 1),
          0.212 + 0.037 * Math.sin(pi * t) - 0.104 * t * t + 0.012 * Math.sin(pi * u),
        ]
      }
      f.shell(chest, (u, t) => mix(c.steel, pearl, 0.13 + 0.47 * (1 - u) + 0.15 * t), 3, 8, feather)
    }
  f.gem(chest, c.rune, [0, 0.403, 0.203], [0.035, great ? 0.096 : 0.069, 0.022], null, true)
}

function sleeve(f, arm, hand, s, c) {
  section(
    f,
    arm,
    c.cloth,
    [
      [0.095, 0.047, 0.057],
      [0.056, 0.107, 0.118],
      [-0.06, 0.1, 0.092],
      [-0.196, 0.068, 0.069],
      [-0.35, 0.049, 0.05],
    ],
    14,
    0.05,
  )
  // Draped oversleeve ends in a single backward point. The front is
  // cut above the elbow to expose the wrist and its articulate claws.
  f.shell(
    arm,
    (u, t) => mix(c.iron, c.steel, 0.25 + 0.35 * (1 - t) + 0.23 * Math.sin(pi * u)),
    16,
    5,
    (u, t) => {
      const a = tau * u
      const back = (1 - Math.cos(a)) / 2
      const r = 0.064 + 0.073 * Math.sin(pi * t * 0.77)
      return [
        s * (0.018 + r * Math.sin(a) + 0.03 * t),
        0.105 - (0.2 + 0.25 * back ** 2) * t,
        r * Math.cos(a) - 0.056 * t * back,
      ]
    },
    true,
  )
  // A crescent of contrasting lining exposes the underside of the upper
  // sleeve. Break the back point into a taper instead of capping the wrist.
  f.shell(
    arm,
    (u, t) => mix(c.steel, c.trim, 0.35 + 0.42 * t),
    9,
    2,
    (u, t) => {
      const a = 0.21 + u * pi * 1.45,
        back = (1 - Math.cos(a)) / 2,
        v = 0.91 + 0.09 * t
      const r = 0.067 + 0.073 * Math.sin(pi * v * 0.77)
      return [
        s * (0.018 + r * Math.sin(a) + 0.03 * v),
        0.105 - (0.2 + 0.25 * back ** 2) * v,
        r * Math.cos(a) - 0.056 * v * back,
      ]
    },
    true,
  )
  section(
    f,
    hand,
    c.steel,
    [
      [0.029, 0.055, 0.058],
      [-0.073, 0.061, 0.059],
      [-0.16, 0.045, 0.036],
      [-0.204, 0.058, 0.031],
      [-0.245, 0.055, 0.035, 0, 0.019],
    ],
    12,
    0,
    false,
  )
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.026,
      y = -0.345 - 0.038 * Math.sin((pi * i) / 3)
    f.rod(hand, c.trim, [x, -0.23, 0.018], [1.49 * x, y, 0.049], 0.015, 0.01, false, 5)
    f.rod(hand, c.trim, [1.49 * x, y, 0.049], [1.7 * x, y - 0.041, 0.101], 0.01, 0.002, false, 5)
  }
  f.rod(
    hand,
    c.trim,
    [-s * 0.044, -0.192, 0.025],
    [-s * 0.097, -0.247, 0.089],
    0.018,
    0.006,
    false,
    5,
  )
}

export function buildWraith(f, rig, design, c) {
  const { body, chest, head, mantle } = rig
  porcelain(f, head, c, !!design)
  const wake = joint(mantle, 'spiritWake')
  shroud(f, chest, wake, c, !!design)
  const grips = []
  for (const s of [-1, 1]) {
    const hip = joint(body, 'hip' + s, s * 0.15, 0.99, 0)
    joint(hip, 'knee' + s, 0, -0.45, 0.015)
    const arm = joint(chest, 'arm' + s, s * (design ? 0.36 : 0.34), 0.56, 0)
    const hand = joint(arm, 'hand' + s, 0, -0.35, 0.03)
    sleeve(f, arm, hand, s, c)
    grips.push(joint(hand, 'grip' + s, 0, -0.26, 0.03))
  }
  design?.dress({ ...f, ...rig, ...c, left: grips[0], right: grips[1] })
}
