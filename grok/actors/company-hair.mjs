// Angles are measured around the head from the face, and down from the crown.
// Each fringe section specifies its own origin, direction, length and width.
import { windLocks } from './hair-accents.mjs'

const fringe = {
  marshal: [
    [-0.64, 0.57, 1.72, 0.056],
    [-0.72, 0.17, 1.51, 0.047],
    [-0.86, -0.47, 1.8, 0.048],
    [-0.6, 0.86, 1.59, 0.052],
    [-0.48, 1.18, 1.67, 0.036],
    [-0.72, -1.11, 1.97, 0.047],
    [-0.88, -1.32, 2.36, 0.029],
    [-0.59, 0.36, 1.87, 0.018],
    [-0.8, -0.92, 2.07, 0.017],
  ],
  ironwright: [
    [-1.12, -0.62, 1.73, 0.048],
    [-0.94, -0.29, 1.54, 0.048],
    [-0.91, 0.13, 1.64, 0.043],
    [-0.73, 0.49, 1.47, 0.045],
    [-0.67, 0.75, 1.59, 0.037],
    [-0.55, 1.1, 1.41, 0.038],
    [-1.2, -1.18, 1.89, 0.032],
    [-0.82, -0.08, 1.81, 0.017],
    [-0.69, 0.88, 1.61, 0.018],
  ],
  pathfinder: [
    [0.93, 0.67, 1.84, 0.049],
    [0.74, 0.33, 1.51, 0.046],
    [0.75, -0.09, 1.66, 0.054],
    [0.72, -0.53, 1.76, 0.051],
    [0.59, -0.84, 1.68, 0.031],
    [0.76, -1.14, 1.95, 0.044],
    [0.94, 1.08, 2.02, 0.032],
    [0.58, -0.34, 1.92, 0.021],
    [0.84, 0.85, 1.98, 0.019],
  ],
  runekeeper: [
    [-0.31, -1.1, 1.88, 0.043],
    [-0.35, -0.73, 1.62, 0.044],
    [-0.41, -0.4, 1.58, 0.045],
    [-0.38, -0.16, 1.53, 0.046],
    [-0.29, 0.2, 1.64, 0.053],
    [-0.14, 0.52, 1.56, 0.041],
    [-0.12, 0.87, 1.61, 0.047],
    [0.0, 1.15, 1.87, 0.031],
    [-0.32, 0.01, 1.7, 0.017],
  ],
}

function scalp(a, l, lift = 0) {
  return [
    (0.214 + lift) * Math.sin(l) * Math.sin(a),
    0.108 + (0.258 + lift) * Math.cos(l),
    -0.008 + (0.208 + lift) * Math.sin(l) * Math.cos(a),
  ]
}

export function companyHair(w, head, loose, alias, ribbon, base, dark) {
  const bangs = fringe[alias]
  if (!bangs) return false
  const short = alias === 'ironwright',
    flowing = alias === 'runekeeper',
    tied = alias === 'pathfinder'
  const turn = tied ? -1 : 1
  function section(parent, start, end, lat, width, curve, lift, tip, i) {
    const path = []
    for (let k = 0; k < 7; k++) {
      const t = k / 6,
        angle = start + (end - start) * t + curve * Math.sin(Math.PI * t)
      path.push(
        scalp(
          angle,
          0.12 + t * (lat - 0.12),
          lift * (0.22 + 0.78 * Math.sin(Math.PI * t)) + tip * t ** 4,
        ),
      )
    }
    ribbon(parent, path, width, i % 5 === 0 ? dark : base, i % 4 === 1)
  }
  // Rotate the crown into a continuous whorl and turn out the broken ends.
  for (let i = 0; i < 23; i++) {
    const f = i / 22,
      a = 1.06 + 4.13 * f,
      wave = Math.sin(i * 2.19)
    const length = short ? 1.86 : flowing ? 2.39 : tied ? 2.12 : 2.27
    section(
      head,
      a - turn * (short ? 1.25 : 0.78),
      a + 0.15 * wave,
      length + 0.21 * wave,
      0.047 + 0.011 * Math.cos(i * 1.6),
      turn * (short ? 0.6 : 0.33),
      0.009 + 0.005 * wave,
      short ? 0.024 + 0.016 * wave : 0.017 + 0.012 * wave,
      i,
    )
  }
  bangs.forEach(([start, end, lat, width], i) => {
    section(
      head,
      start,
      end,
      flowing ? lat + 0.115 : lat,
      width,
      turn * (short ? 0.75 : 0.48),
      0.014 + 0.006 * Math.cos(i),
      0.009 + (i % 3) * 0.004,
      i + 2,
    )
  })
  windLocks(head, loose, alias, ribbon, base, dark)
  // Isolated fine tips follow an underlying lock for most of their length.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const a = side * (1.11 + i * 0.27)
      section(
        head,
        a - 0.63 * turn,
        a + 0.19 * side,
        1.83 + 0.2 * Math.sin(i + side),
        0.0065 + i * 0.001,
        turn * 0.45,
        0.024,
        0.037 + 0.013 * i,
        i + 2,
      )
    }
  }
  if (flowing) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const f = i / 5,
          s = side
        ribbon(
          loose,
          [
            scalp(s * (1.16 + 0.6 * f), 0.77),
            scalp(s * (1.28 + 0.51 * f), 1.44, 0.014),
            [s * (0.19 + 0.045 * f), 0.0, 0.08 - 0.09 * f],
            [s * (0.21 + 0.061 * f), -0.23, 0.218 + 0.045 * f],
            [s * (0.25 + 0.087 * f), -0.58, 0.259 + 0.026 * Math.sin(i)],
            [s * (0.19 + 0.113 * f + 0.056 * Math.sin(i * 0.71)), -0.9 + 0.17 * f, 0.283 + 0.053 * f],
            [
              s * (0.16 + 0.203 * f - 0.071 * Math.sin(i * 0.76)),
              -1.35 + 0.29 * f + 0.07 * Math.sin(2 * i),
              0.31 + 0.047 * f,
            ],
          ],
          0.065 - 0.022 * f,
          i % 4 === 2 ? dark : base,
          i % 3 === 0,
        )
      }
    }
  }
  if (tied) {
    const tie = [-0.153, 0.312, -0.111]
    // Tapered mass beneath the open spiral sections keeps the ponytail
    // connected in profile, even when its tips move apart.
    const core = [
      tie,
      [-0.244, 0.366, -0.105],
      [-0.297, 0.254, -0.095],
      [-0.309, 0.093, -0.029],
      [-0.286, -0.066, 0.041],
      [-0.309, -0.208, 0.069],
      [-0.369, -0.316, 0.081],
    ]
    w.shell(
      loose,
      (u, t) => (t < 0.2 ? dark : base),
      12,
      18,
      (u, t) => {
        const j = Math.min(core.length - 2, Math.floor(t * (core.length - 1)))
        const f = t * (core.length - 1) - j,
          a = u * Math.PI * 2
        const p = core[j].map((v, k) => v + (core[j + 1][k] - v) * f)
        const r = 0.041 * (0.2 + 0.83 * Math.sin(Math.PI * t) ** 0.65) * (1 - t ** 4)
        return [p[0] + r * Math.cos(a), p[1], p[2] + r * 0.88 * Math.sin(a)]
      },
      true,
    )
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9,
        x = Math.cos(a),
        z = Math.sin(a)
      ribbon(
        loose,
        [
          tie,
          [-0.247 + 0.027 * x, 0.383 + 0.028 * z, -0.1 + 0.031 * z],
          [-0.292 + 0.061 * x, 0.261 + 0.036 * z, -0.103 + 0.042 * z],
          [-0.318 + 0.059 * x, 0.094, -0.026 + 0.052 * z],
          [-0.283 + 0.057 * z, -0.07, 0.049 - 0.048 * x],
          [-0.307 + 0.054 * z, -0.202 + 0.02 * x, 0.07 - 0.046 * x],
          [-0.353 + 0.062 * z + 0.037 * x, -0.34 + 0.1 * z, 0.094 - 0.043 * x],
        ],
        0.052 + 0.013 * z,
        i % 3 ? base : dark,
        i % 3 === 1,
      )
    }
    for (let i = 0; i < 3; i++)
      w.gem(
        head,
        i === 1 ? 0xffde8b : 0xc3944b,
        [-0.174 - i * 0.018, 0.32 + i * 0.013, -0.052],
        [0.012, 0.033, 0.011],
        [0, 0, -0.43 - i * 0.32],
      )
  }
  if (flowing || tied) {
    // A plait crosses the temple diagonally, like the original company portrait.
    // Three strands trade depth as they loop around a common centerline.
    const side = tied ? -1 : 1
    for (let strand = 0; strand < 3; strand++) {
      const path = []
      for (let j = 0; j <= 16; j++) {
        const t = j / 16,
          phase = 3.8 * Math.PI * t + (strand * Math.PI * 2) / 3
        const p = scalp(
          side * (0.62 + 1.08 * t),
          0.58 + 0.88 * t + 0.038 * Math.sin(phase),
          0.022 + 0.008 * Math.cos(phase),
        )
        path.push(p)
      }
      ribbon(head, path, 0.0115, strand === 2 ? dark : base, strand !== 0)
    }
    for (const t of [0.31, 0.78]) {
      const p = scalp(side * (0.62 + 1.08 * t), 0.58 + 0.88 * t, 0.033)
      w.gem(head, 0xd7b37a, p, [0.009, 0.015, 0.008], [0, 0, side * 0.53])
    }
  }
  // Nape and temple ends are free on the drape joint; the roots overlap the cap.
  const sections = short ? 14 : 16
  for (let i = 0; i < sections; i++) {
    const a = 1.1 + (4.08 * i) / (sections - 1),
      x = Math.sin(a),
      z = Math.cos(a),
      wave = Math.sin(i * 2.28)
    const length = flowing
      ? 0.88 + 0.27 * wave
      : short
        ? 0.075 + 0.036 * wave
        : tied
          ? 0.13 + 0.039 * wave
          : 0.2 + 0.066 * wave
    const flick = short ? 0.027 : tied ? 0.018 : 0.052
    ribbon(
      short ? head : loose,
      [
        scalp(a - 0.37 * turn, 1.47, -0.014),
        scalp(a - 0.18 * turn, 1.67, -0.004),
        scalp(a, 1.91, 0.013),
        [(0.205 + 0.013 * wave) * x, 0.015, 0.201 * z - 0.012],
        [(0.196 + 0.022 * wave) * x + turn * 0.015, -length * 0.6, 0.189 * z - 0.024],
        [(0.195 + flick * wave) * x + turn * 0.034, -length, 0.18 * z - 0.039],
      ],
      0.041 + 0.015 * Math.cos(i * 1.4),
      i % 5 === 0 ? dark : base,
      i % 4 === 2,
    )
  }
  return true
}
