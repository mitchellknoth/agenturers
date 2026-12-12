// Sculpt the outline separately from the fitted hairline. These open tufts
// curve away from the skull and turn back to a fine, unsupported point.
export function windLocks(head, loose, alias, ribbon, base, dark) {
  const marshal = alias === 'marshal',
    smith = alias === 'ironwright',
    scout = alias === 'pathfinder'
  const flip = scout ? -1 : 1
  if (marshal || smith || scout) {
    // Each gesture has its own root, apex, tip and width in front elevation.
    const strokes = marshal
      ? [
          [-0.06, 0.34, -0.156, 0.397, -0.251, 0.3, 0.034],
          [-0.02, 0.352, 0.081, 0.409, 0.17, 0.344, 0.027],
          [0.05, 0.335, 0.185, 0.319, 0.276, 0.339, 0.05],
          [0.103, 0.3, 0.215, 0.273, 0.31, 0.294, 0.043],
          [0.133, 0.255, 0.239, 0.22, 0.294, 0.231, 0.031],
          [-0.102, 0.285, -0.218, 0.231, -0.274, 0.263, 0.036],
          [-0.143, 0.236, -0.234, 0.16, -0.285, 0.17, 0.031],
          [-0.17, 0.167, -0.224, 0.046, -0.276, 0.054, 0.024],
          [0.176, 0.194, 0.242, 0.143, 0.277, 0.169, 0.02],
          [-0.173, 0.105, -0.183, -0.012, -0.23, -0.092, 0.031],
        ]
      : smith
        ? [
            [-0.1, 0.28, -0.207, 0.286, -0.228, 0.214, 0.034],
            [-0.12, 0.304, -0.165, 0.379, -0.232, 0.325, 0.041],
            [-0.07, 0.339, -0.111, 0.405, -0.171, 0.373, 0.033],
            [-0.035, 0.345, 0.04, 0.399, 0.108, 0.418, 0.037],
            [0.013, 0.33, 0.127, 0.372, 0.208, 0.398, 0.042],
            [0.081, 0.31, 0.168, 0.326, 0.242, 0.348, 0.031],
            [0.13, 0.268, 0.213, 0.27, 0.255, 0.283, 0.029],
            [0.158, 0.215, 0.216, 0.219, 0.234, 0.228, 0.017],
          ]
        : [
            [0.09, 0.293, 0.181, 0.217, 0.217, 0.233, 0.026],
            [-0.108, 0.252, -0.194, 0.203, -0.214, 0.232, 0.025],
            [0.164, 0.182, 0.221, 0.093, 0.204, 0.021, 0.031],
            [-0.158, 0.157, -0.217, 0.056, -0.189, -0.033, 0.03],
          ]
    strokes.forEach(([x0, y0, x1, y1, x2, y2, width], i) => {
      const sideY = y1 - (y1 > 0.35 ? 0.045 : 0.022),
        tipY = y2 - 0.049
      // Lay most of the stroke against the dome; only the final curl
      // leaves it. The dome depth prevents isolated floating wedges.
      function onSkull(x, y, offset) {
        const front =
          0.208 * Math.sqrt(Math.max(0, 1 - (x / 0.214) ** 2 - ((y - 0.108) / 0.258) ** 2)) - 0.008
        return [flip * x, y, Math.max(0.038, front) + offset]
      }
      ribbon(
        head,
        [
          onSkull(x0, y0, 0.012),
          onSkull(x0 * 0.6 + x1 * 0.4, y0 * 0.45 + sideY * 0.55 + 0.006, 0.018),
          onSkull(x1, sideY, 0.022),
          onSkull(x1 * 0.5 + x2 * 0.5, sideY * 0.58 + tipY * 0.42 - 0.006, 0.014),
          onSkull(x2, tipY, 0.004),
        ],
        width * (y1 > 0.35 ? 0.68 : 1),
        i % 5 === 2 ? dark : base,
        i % 3 !== 1,
        true,
      )
    })
  }
  // A couple of separate, fine curls rise out of the part rather than
  // putting an opaque spike directly on the top of every section.
  for (let i = 0; i < 2; i++) {
    const s = smith ? -1 : flip,
      lift = alias === 'runekeeper' ? 0.012 : 0.031
    ribbon(
      head,
      [
        [s * -0.052, 0.327, -0.094],
        [s * -0.04, 0.36, -0.061],
        [s * (0.021 + i * 0.012), 0.377 + lift, -0.014],
        [s * 0.098, 0.37 + lift, 0.033],
        [s * (0.135 + i * 0.016), 0.33 - i * 0.016, 0.061],
      ],
      0.005 - i * 0.0012,
      base,
      true,
    )
  }
  if (alias === 'runekeeper' || marshal) {
    for (const side of [-1, 1]) {
      const s = side,
        long = alias === 'runekeeper'
      ribbon(
        loose,
        [
          [s * 0.127, 0.263, 0.129],
          [s * 0.187, 0.155, 0.149],
          [s * 0.176, 0.068, 0.172],
          [s * 0.171, -0.022, 0.179],
          [s * (long ? 0.238 : 0.22), -0.104, 0.145],
          [s * (long ? 0.224 : 0.247), long ? -0.29 : -0.137, 0.117],
        ],
        long ? 0.026 : 0.035,
        base,
        true,
      )
      ribbon(
        loose,
        [
          [s * 0.166, 0.206, 0.124],
          [s * 0.204, 0.119, 0.126],
          [s * 0.193, 0.024, 0.157],
          [s * 0.192, -0.071, 0.167],
          [s * 0.232, -0.163, 0.154],
        ],
        0.008,
        base,
        false,
      )
    }
  }
}
