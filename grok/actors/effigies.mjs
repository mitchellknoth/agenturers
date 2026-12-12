// Profiles run from collar to hem. Each ring carries its own centre, so the
// outline can lean, bend, or flare without a stack of separate primitives.
import { joint } from './forge.mjs'

const tau = 2 * Math.PI
function contour(f, bone, color, rings, finish = {}) {
  const { pleats = 0, ripple = 0, split = 0, textile = false } = finish
  f.shell(
    bone,
    color,
    pleats ? 40 : 20,
    rings.length - 1,
    (u, t) => {
      const [y, width, depth, x = 0, z = 0] = rings[Math.round(t * (rings.length - 1))]
      const a = u * tau
      const fold = Math.cos(pleats * a + 0.48 * t)
      const radius = 1 + ripple * t * fold
      return [
        x + width * radius * Math.sin(a),
        y - (split * t ** 3 * (1 + fold)) / 2,
        z + depth * radius * Math.cos(a),
      ]
    },
    textile,
  )
}

function veil(f, mantle, s, color, edge) {
  // A trailing width runs from the opposite shoulder into a swept point.
  const path = (u, t) => {
    const point = Math.sin(Math.PI * u)
    const span = (0.14 + 0.11 * Math.sin(Math.PI * t)) * (1 - 0.75 * t * t)
    return [
      s * (0.13 + 0.21 * t + 0.14 * t * t + (2 * u - 1) * span),
      0.09 - 1.5 * t - 0.19 * t * t * point,
      -0.12 - 0.25 * t - 0.09 * Math.sin(Math.PI * t) + 0.045 * Math.cos(2 * Math.PI * u + 0.7 * t),
    ]
  }
  f.shell(mantle, color, 14, 12, path, true)
  f.shell(mantle, edge, 2, 12, (u, t) => {
    const [x, y, z] = path(0.12 + 0.033 * u, t)
    return [x, y, z - 0.002]
  })
}

function castellanArmor(f, rig, c) {
  const { chest, head, mantle } = rig
  contour(f, chest, c.iron, [
    [0.7, 0.16, 0.13],
    [0.62, 0.32, 0.19],
    [0.49, 0.36, 0.207],
    [0.27, 0.27, 0.172],
    [0.08, 0.2, 0.15],
    [-0.09, 0.246, 0.179],
  ])
  contour(f, chest, c.steel, [
    [0.64, 0.18, 0.15],
    [0.58, 0.316, 0.192],
    [0.48, 0.355, 0.214],
    [0.38, 0.31, 0.19],
    [0.27, 0.228, 0.172],
  ])
  // A high gorget bridges the breast and the moving visor. The lower
  // scallops expose the mail only in narrow gaps when the thighs swing.
  contour(f, chest, c.iron, [
    [0.86, 0.093, 0.09],
    [0.77, 0.135, 0.13],
    [0.63, 0.177, 0.15],
  ])
  contour(f, chest, c.steel, [
    [0.74, 0.14, 0.13],
    [0.69, 0.189, 0.157],
    [0.62, 0.255, 0.202],
    [0.57, 0.298, 0.211],
  ])
  for (const s of [-1, 1]) {
    f.plate(
      chest,
      c.steel,
      [
        [s * 0.01, 0.65],
        [s * 0.19, 0.69],
        [s * 0.32, 0.6],
        [s * 0.28, 0.54],
        [s * 0.09, 0.47],
        [s * 0.016, 0.51],
      ],
      0.194,
      0.054,
    )
    f.plate(
      chest,
      c.trim,
      [
        [s * 0.039, 0.57],
        [s * 0.203, 0.625],
        [s * 0.14, 0.567],
        [s * 0.036, 0.533],
      ],
      0.247,
      0.009,
    )
    for (let j = 0; j < 3; j++) {
      const y = 0.076 - j * 0.105,
        x = s * (0.142 + j * 0.014)
      f.plate(
        chest,
        j === 1 ? 0x8d9299 : c.steel,
        [
          [x - 0.099, y + 0.009],
          [x + 0.092, y + 0.023],
          [x + 0.104, y - 0.054],
          [x + s * 0.022, y - 0.134],
          [x - 0.097, y - 0.081],
        ],
        0.172 + 0.003 * j,
        0.032,
      )
    }
  }
  contour(f, head, c.steel, [
    [0.33, 0.03, 0.03],
    [0.285, 0.14, 0.14],
    [0.18, 0.197, 0.179],
    [0.065, 0.181, 0.179],
    [-0.1, 0.118, 0.14],
    [-0.16, 0.042, 0.07],
  ])
  f.plate(
    head,
    c.iron,
    [
      [-0.183, 0.154],
      [0, 0.19],
      [0.183, 0.154],
      [0.131, -0.004],
      [0, -0.128],
      [-0.131, -0.004],
    ],
    0.165,
    0.071,
  )
  for (const s of [-1, 1]) {
    veil(f, mantle, s, c.cloth, c.trim)
    f.rod(head, c.rune, [s * 0.02, 0.115, 0.232], [s * 0.15, 0.145, 0.198], 0.012, 0.006, true)
    f.plate(
      chest,
      c.trim,
      [
        [s * 0.022, 0.46],
        [s * 0.28, 0.57],
        [s * 0.24, 0.49],
        [s * 0.018, 0.38],
      ],
      0.212,
      0.015,
    )
    f.plate(
      chest,
      c.steel,
      [
        [s * 0.02, 0.25],
        [s * 0.202, 0.32],
        [s * 0.221, 0.23],
        [s * 0.05, 0.14],
      ],
      0.158,
      0.04,
    )
    f.plate(
      chest,
      c.cloth,
      [
        [s * 0.015, 0.08],
        [s * 0.21, 0.12],
        [s * 0.253, -0.25],
        [s * 0.19, -0.435],
        [s * 0.09, -0.36],
      ],
      0.162,
      0.035,
    )
  }
  f.plate(
    chest,
    c.trim,
    [
      [0, 0.5],
      [0.051, 0.41],
      [0, 0.3],
      [-0.051, 0.41],
    ],
    0.225,
    0.017,
  )
}
function armoredLeg(f, hip, knee, s, c) {
  contour(f, hip, c.iron, [
    [0.05, 0.11, 0.117],
    [-0.05, 0.142, 0.152],
    [-0.2, 0.143, 0.14],
    [-0.32, 0.117, 0.124],
    [-0.49, 0.083, 0.091],
  ])
  contour(f, knee, c.steel, [
    [0.071, 0.07, 0.08],
    [0.035, 0.124, 0.132],
    [-0.043, 0.132, 0.151, 0, 0.024],
    [-0.13, 0.105, 0.128],
    [-0.24, 0.11, 0.118, s * 0.015, -0.01],
    [-0.38, 0.074, 0.086],
    [-0.425, 0.077, 0.08],
  ])
  f.plate(
    knee,
    c.steel,
    [
      [0, 0.105],
      [s * 0.121, 0.032],
      [s * 0.105, -0.08],
      [0, -0.226],
      [-s * 0.094, -0.083],
      [-s * 0.104, 0.029],
    ],
    0.148,
    0.043,
  )
  f.plate(
    knee,
    c.trim,
    [
      [0, 0.069],
      [s * 0.074, 0.001],
      [s * 0.044, -0.082],
      [0, -0.18],
      [-s * 0.055, -0.065],
    ],
    0.189,
    0.024,
  )
  const ankle = joint(knee, 'ankle' + s, 0, -0.438, 0)
  contour(f, ankle, c.iron, [
    [0.092, 0.075, 0.084],
    [0.02, 0.101, 0.138, 0, 0.042],
    [-0.032, 0.114, 0.214, 0, 0.096],
    [-0.085, 0.112, 0.21, 0, 0.096],
    [-0.097, 0.097, 0.194, 0, 0.096],
  ])
  f.plate(
    ankle,
    c.steel,
    [
      [-0.087, 0.037],
      [0, 0.083],
      [0.087, 0.037],
      [0.083, -0.018],
      [0, -0.052],
      [-0.083, -0.018],
    ],
    0.182,
    0.081,
  )
}

export function buildEffigy(f, rig, design, c) {
  castellanArmor(f, rig, c)
  const grips = []
  for (const s of [-1, 1]) {
    const hip = joint(rig.body, 'hip' + s, s * 0.15, 0.99, 0)
    const knee = joint(hip, 'knee' + s, 0, -0.45, 0.015)
    armoredLeg(f, hip, knee, s, c)
    const arm = joint(rig.chest, 'arm' + s, s * 0.43, 0.56, 0)
    const hand = joint(arm, 'hand' + s, 0, -0.35, 0.03)
    contour(f, arm, c.iron, [
      [0.145, 0.025, 0.03],
      [0.092, 0.076, 0.084],
      [0.039, 0.146, 0.15],
      [-0.093, 0.139, 0.135],
      [-0.23, 0.098, 0.108],
      [-0.37, 0.087, 0.091],
    ])
    const width = s === 1 ? 0.215 : 0.17
    contour(f, arm, c.steel, [
      [0.18, 0.022, 0.035, s * 0.024],
      [0.137, width * 0.69, 0.133],
      [0.065, width, 0.164],
      [-0.024, width * 1.12, 0.18, s * 0.025],
      [-0.11, width, 0.145, s * 0.047],
    ])
    f.plate(
      arm,
      c.trim,
      [
        [0, 0.099],
        [s * (width + 0.04), 0.006],
        [s * (width + 0.024), -0.046],
        [s * 0.05, 0.021],
      ],
      0.125,
      0.025,
    )
    contour(f, hand, c.steel, [
      [0.041, 0.086, 0.09],
      [-0.024, 0.112, 0.117],
      [-0.087, 0.124, 0.12],
      [-0.196, 0.083, 0.09],
      [-0.24, 0.077, 0.08],
    ])
    contour(f, hand, c.iron, [
      [-0.18, 0.07, 0.071],
      [-0.199, 0.076, 0.079],
      [-0.24, 0.089, 0.09],
      [-0.295, 0.086, 0.097],
      [-0.322, 0.055, 0.07],
    ])
    grips.push(joint(hand, 'grip' + s, 0, -0.26, 0.03))
  }
  design?.dress({ ...f, ...rig, ...c, left: grips[0], right: grips[1] })
}
