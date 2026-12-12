import { crownSweeps } from './crown-sweeps.mjs'
import { fringe } from './fringe.mjs'

// Coordinates are head-local. Root the broad sections under the crown and let
// related, narrower sections peel away at different points in their sweep.
export function leadLocks(brush, head, loose, alias) {
  const { ribbon: stroke } = brush
  fringe(brush, head, alias)
  crownSweeps(brush, head, alias)
  const fall = (t) => t ** 1.7
  if (alias === 'ironwright') {
    for (const [shift, height, width] of [
      [0, 0, 0.048],
      [-0.046, 0.021, 0.031],
      [0.049, -0.013, 0.019],
    ]) {
      const path = [
        [0.139, 0.266, 0.074],
        [0.09, 0.371, 0.081],
        [0.003, 0.414, 0.087],
        [-0.094, 0.373, 0.132],
        [-0.154, 0.284, 0.162],
        [-0.17, 0.204, 0.145],
        [-0.192, 0.159, 0.115],
      ]
      stroke(
        head,
        path.map(([x, y, z], i) => [
          x + (shift * i) / 6,
          y + (height * i) / 6,
          z - shift,
        ]),
        width,
        1.18,
      )
    }
    stroke(
      head,
      [
        [0.14, 0.28, 0.11],
        [0.082, 0.311, 0.162],
        [0.024, 0.279, 0.202],
        [-0.04, 0.215, 0.224],
        [-0.105, 0.158, 0.206],
        [-0.148, 0.111, 0.174],
      ],
      0.048,
      1.24,
    )
    return
  }
  const marshal = alias === 'marshal',
    sage = alias === 'runekeeper'
  for (const s of [-1, 1]) {
    // A softly parted crown sweeps over the temples. Offset the second
    // section in depth so the camera sees its edge as it orbits the cheek.
    const origin = marshal ? 0.006 : sage ? -0.031 : 0.036
    for (const [offset, width, yTip, tone] of [
      [0, 0.049, 0.042, 1.14],
      [0.039, 0.034, -0.051, 0.97],
      [-0.022, 0.018, 0.113, 1.24],
    ]) {
      stroke(
        head,
        [
          [origin, 0.352, 0.083 - offset],
          [origin + s * 0.06, marshal ? 0.355 : 0.342, 0.111 - offset],
          [s * (0.118 + offset), 0.295, 0.162 - offset],
          [s * (0.159 + offset), 0.21, 0.174 - offset],
          [s * (0.168 + offset), 0.137, 0.151 - offset],
          [s * (0.148 + offset), yTip, 0.148 - offset],
        ],
        width,
        tone,
      )
    }
    if (marshal) {
      // Gather the rear waves into a low tie, then release two soft points.
      stroke(
        loose,
        [
          [s * 0.17, 0.22, -0.101],
          [s * 0.185, 0.081, -0.151],
          [s * 0.117, -0.059, -0.204],
          [s * 0.046, -0.129, -0.218],
          [s * 0.061, -0.224, -0.244],
          [s * 0.103, -0.322, -0.237],
          [s * 0.092, -0.417, -0.194],
        ],
        0.055,
        1.03,
        fall,
      )
    } else if (sage) {
      for (const [dx, depth, end, width] of [
        [0.014, 0.04, -1.19, 0.075],
        [0.053, -0.037, -0.89, 0.047],
      ]) {
        stroke(
          loose,
          [
            [s * 0.125, 0.284, 0.098],
            [s * (0.187 + dx), 0.133, 0.118],
            [s * (0.204 + dx), -0.073, 0.145],
            [s * (0.264 + dx), -0.33, 0.227 + depth],
            [s * (0.252 + dx), -0.61, 0.266 + depth],
            [s * (0.196 + dx), -0.78, 0.293 + depth],
            [s * (0.254 + dx), end, 0.281 + depth],
          ],
          width,
          1.13,
          fall,
          0.23,
        )
      }
    } else {
      stroke(
        loose,
        [
          [s * 0.134, 0.264, 0.112],
          [s * 0.201, 0.14, 0.104],
          [s * 0.215, 0.036, 0.117],
          [s * 0.199, -0.088, 0.146],
          [s * 0.229, s < 0 ? -0.09 : -0.174, 0.161],
          [s * 0.245, s < 0 ? -0.126 : -0.282, 0.124],
        ],
        0.044,
        1.09,
        fall,
      )
    }
  }
}
