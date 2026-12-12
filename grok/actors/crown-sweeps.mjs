// The high roots sit inside the fitted cap. Paired strokes fan out only
// after clearing the temple; the smaller point takes its own tangent.
export function crownSweeps(brush, head, alias) {
  const lock = (points, width, tone) => brush.ribbon(head, points, width, tone)
  if (alias === 'marshal') {
    // The jaw curtains turn in and then flick out. Adjacent locks share
    // the high root, but leave the cheek at different depths and lengths.
    for (const s of [-1, 1]) {
      for (const [z, tip, reach, width] of [
        [0.066, -0.118, 0.238, 0.036],
        [0.015, -0.078, 0.271, 0.03],
        [-0.038, -0.153, 0.259, 0.025],
      ]) {
        lock([
          [s * 0.073, 0.342, 0.05 + z],
          [s * 0.151, 0.277, 0.091 + z],
          [s * 0.193, 0.168, 0.085 + z],
          [s * 0.207, 0.077, 0.067 + z],
          [s * 0.224, 0.007, 0.055 + z],
          [s * (reach + 0.011), tip + 0.046, 0.075 + z],
          [s * reach, tip, 0.108 + z],
        ], width, 1.03 + z)
      }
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
