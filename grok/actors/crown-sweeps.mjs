// The high roots sit inside the fitted cap. Paired strokes fan out only
// after clearing the temple; the smaller point takes its own tangent.
export function crownSweeps(brush, head, alias) {
  const lock = (points, width, tone) => brush.ribbon(head, points, width, tone)
  if (alias === 'marshal') {
    // Wind-combed layers turn out over the low tie on both sides.
    for (const side of [-1, 1]) {
      for (const [depth, reach, tip, width] of [
        [0.063, 0.285, -0.068, 0.052],
        [0.01, 0.302, -0.019, 0.043],
        [-0.046, 0.297, -0.108, 0.038],
        [-0.08, 0.317, -0.07, 0.022],
      ]) {
        const path = [
          [0.085, 0.308, 0.06],
          [0.169, 0.243, 0.073],
          [0.211, 0.133, 0.061],
          [0.218, 0.05, 0.036],
          [0.247, -0.009, 0.018],
          [reach - 0.016, tip + 0.018, -0.004],
          [reach, tip, -0.013],
        ]
        lock(
          path.map(([x, y, z], i) => [side * x, y + (0.014 * side * i) / 5, z + depth]),
          width,
          1.04 + depth,
        )
      }
    }
  } else if (alias === 'ironwright') {
    // An off-centre rolled pompadour ends in a staggered, forward hook.
    brush.grid(
      head,
      12,
      12,
      (u, t) => {
        const a = 2 * Math.PI * u,
          belly = Math.sin(Math.PI * t) ** 0.72
        return [
          0.146 - 0.374 * t,
          0.27 + 0.115 * belly + 0.038 * belly * Math.cos(a),
          0.066 - 0.014 * t + 0.094 * belly * Math.sin(a),
        ]
      },
      6,
      0.94,
      185,
    )
    for (const [depth, height, tip, width] of [
      [0.045, 0.439, -0.241, 0.048],
      [-0.008, 0.428, -0.258, 0.037],
      [-0.064, 0.41, -0.247, 0.032],
    ]) {
      lock(
        [
          [0.138, 0.25, 0.06 + depth],
          [0.101, 0.335, 0.082 + depth],
          [0.018, height - 0.027, 0.077 + depth],
          [-0.078, height, 0.06 + depth],
          [-0.146, height - 0.024, 0.075 + depth],
          [-0.184, 0.337, 0.102 + depth],
          [tip, 0.291, 0.12 + depth],
        ],
        width,
        1.17,
      )
    }
  } else if (alias === 'runekeeper') {
    // Two smooth rolls sweep above the ear wires without adding a moving
    // strand near the chest. The longer falls below them retain their rig.
    for (const [depth, width] of [
      [0.032, 0.042],
      [-0.014, 0.027],
    ]) {
      lock(
        [
          [-0.073, 0.296, 0.081 + depth],
          [-0.055, 0.375, 0.031 + depth],
          [0.032, 0.391, 0.02 + depth],
          [0.124, 0.342, 0.052 + depth],
          [0.18, 0.274, 0.076 + depth],
          [0.213, 0.22, 0.064 + depth],
          [0.224, 0.158, 0.025 + depth],
        ],
        width,
        1.13,
      )
    }
  }
}
