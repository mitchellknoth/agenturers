// Each cut has its own scalp flow and dominant contour. The crown is rigid;
// long falling sections use the rig's animated tresses joint.
export function companyHair(w, head, loose, alias, ribbon, base, dark) {
  const lock = (bone, path, width, i) =>
    ribbon(bone, path, width, i % 4 === 0 ? dark : base, i % 3 === 1)
  const tau = Math.PI * 2
  if (alias === 'ironwright') {
    // A tightly cropped temple band under an upswept, broken quiff.
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 13; i++) {
        const a = (tau * (i + row * 0.37)) / 13,
          x = Math.sin(a),
          z = Math.cos(a)
        const r = 0.17 - row * 0.045,
          y = 0.208 + row * 0.057
        lock(
          head,
          [
            [r * x, y, r * z],
            [r * x + 0.016, y + 0.037, r * z + 0.018],
            [(r + 0.021) * x + 0.035, y + 0.078, (r + 0.021) * z],
            [
              (r + 0.039) * x + 0.066 + 0.027 * Math.sin(i * 1.81),
              y + 0.084 + 0.038 * Math.sin(i * 2.3),
              (r + 0.032) * z - 0.017,
            ],
          ],
          0.042 - row * 0.003,
          i + row,
        )
      }
    }
    return true
  }
  if (alias === 'runekeeper') {
    // Curtain of blunt bangs: comb all tips to one low line above the eyes.
    for (let i = 0; i < 15; i++) {
      const u = (i - 7) / 7,
        x = u * 0.171,
        z = 0.204 - 0.068 * u * u
      lock(
        head,
        [
          [x * 0.29, 0.35, -0.015],
          [x * 0.72, 0.318, 0.102],
          [x * 0.95, 0.229, z - 0.009],
          [x, 0.151, z],
          [x + 0.007, 0.103 + 0.012 * u * u + 0.006 * Math.sin(i * 2), z],
        ],
        0.028,
        i,
      )
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const f = i / 7,
          end = -1.36 + 0.34 * f
        lock(
          loose,
          [
            [side * 0.078, 0.32, -0.07],
            [side * (0.167 + 0.025 * f), 0.229, 0.038 - 0.095 * f],
            [side * (0.188 + 0.026 * f), 0.03, 0.094 - 0.1 * f],
            [side * (0.218 + 0.051 * f), -0.25, 0.205 + 0.057 * f],
            [side * (0.221 + 0.102 * f), -0.6, 0.258 + 0.067 * f],
            [side * (0.272 + 0.112 * f), -0.94, 0.291 + 0.052 * f],
            [side * (0.193 + 0.201 * f), end, 0.298 + 0.056 * f],
          ],
          0.043 + 0.011 * Math.sin(i),
          i,
        )
      }
    }
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) / 4
      lock(
        loose,
        [
          [0.045 * u, 0.347, -0.05],
          [0.145 * u, 0.21, -0.167],
          [0.193 * u, -0.07, -0.182],
          [0.24 * u, -0.57, -0.193],
          [0.27 * u + 0.033, -1.03 + 0.16 * u * u, -0.226],
        ],
        0.049,
        i,
      )
    }
    return true
  }
  if (alias === 'pathfinder') {
    // Gather at the upper left, then cascade over that shoulder in a broad S.
    const tie = [-0.15, 0.312, -0.113]
    for (let i = 0; i < 14; i++) {
      const a = (tau * i) / 14,
        x = Math.cos(a),
        z = Math.sin(a)
      lock(
        loose,
        [
          tie,
          [-0.253 + 0.031 * x, 0.395 + 0.028 * z, -0.114 + 0.03 * z],
          [-0.332 + 0.052 * x, 0.297, -0.112 + 0.045 * z],
          [-0.338 + 0.052 * x, 0.108, -0.052 + 0.052 * z],
          [-0.289 + 0.046 * x, -0.046, 0.02 + 0.047 * z],
          [-0.319 + 0.044 * x, -0.218, 0.038 + 0.039 * z],
          [-0.382 + 0.072 * x, -0.34 + 0.079 * z, 0.084 + 0.031 * z],
        ],
        0.043,
        i,
      )
    }
    w.gem(head, 0xe3b357, [-0.182, 0.322, -0.04], [0.038, 0.049, 0.038])
    for (let i = 0; i < 3; i++)
      w.gem(
        head,
        0xffd68b,
        [-0.196 - i * 0.014, 0.337 + i * 0.013, -0.018],
        [0.012, 0.041, 0.012],
        [0, 0, -0.48 - i * 0.25],
      )
  } else if (alias !== 'marshal') return false
  const captain = alias === 'marshal'
  // A diagonal sweep passes the center line, in staggered overlapping chunks.
  for (let i = 0; i < 12; i++) {
    const t = i / 11,
      dir = captain ? 1 : -1
    const x = dir * (-0.154 + 0.22 * t),
      end = dir * (-0.12 + 0.32 * t)
    lock(
      head,
      [
        [dir * -0.089, 0.322, -0.1 + 0.078 * t],
        [x * 0.64, 0.36 + 0.028 * Math.sin(i), 0.047],
        [x + dir * 0.068, 0.277 + 0.032 * t, 0.173 - 0.033 * t],
        [end + dir * 0.043, 0.205 - 0.033 * t, 0.208 - 0.04 * t],
        [
          end - dir * (captain ? 0.048 : 0.018),
          0.142 - 0.099 * t + 0.022 * Math.sin(i * 1.7),
          0.212 - 0.055 * t,
        ],
      ],
      0.034 + 0.008 * Math.sin(i),
      i,
    )
  }
  if (captain) {
    for (let i = 0; i < 6; i++) {
      const f = i / 5
      lock(
        loose,
        [
          [-0.11, 0.32, 0.035],
          [-0.18, 0.265, 0.096],
          [-0.195 - 0.019 * f, 0.17, 0.137 - 0.036 * f],
          [-0.168 - 0.037 * f, 0.071, 0.147 - 0.022 * f],
          [-0.205 - 0.028 * f, -0.02, 0.145 - 0.023 * f],
          [-0.232 - 0.043 * f, -0.13 + 0.09 * f, 0.122 - 0.046 * f],
        ],
        0.032 - i * 0.002,
        i,
      )
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const f = i / 8,
        s = side,
        kick = captain ? 0.105 : 0.025
      lock(
        loose,
        [
          [s * 0.056, 0.334, -0.045],
          [s * 0.159, 0.293, 0.093 - 0.193 * f],
          [s * (0.193 + 0.033 * f), 0.185, 0.111 - 0.221 * f],
          [s * (0.183 + 0.039 * f), 0.078 + 0.122 * f, 0.129 - 0.242 * f],
          [s * (0.188 + kick * f), -0.159 + 0.394 * f + 0.032 * Math.sin(i * 2), 0.108 - 0.288 * f],
        ],
        0.037,
        i,
      )
    }
  }
  return true
}
