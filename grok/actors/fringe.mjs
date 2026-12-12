// Each stroke follows a cubic on the projected forehead. The breadth is
// perpendicular to the sweep; reprojecting both edges onto the cranium
// keeps the roots embedded and the outer edge fitted over the temple.
const designs = {
  // root, two guide points, tip, maximum half-width (head-local units)
  marshal: [
    [0.035, 0.348, 0.052, 0.252, -0.003, 0.196, -0.051, 0.107, 0.029],
    [0.019, 0.329, -0.011, 0.225, -0.072, 0.168, -0.111, 0.088, 0.026],
    [-0.003, 0.321, -0.054, 0.244, -0.109, 0.156, -0.153, 0.1, 0.026],
    [-0.041, 0.308, -0.087, 0.24, -0.133, 0.13, -0.17, 0.092, 0.017],
    [0.046, 0.328, 0.044, 0.249, 0.092, 0.183, 0.126, 0.115, 0.029],
    [0.081, 0.312, 0.093, 0.23, 0.151, 0.199, 0.164, 0.142, 0.026],
    [0.018, 0.25, 0.016, 0.208, -0.028, 0.167, -0.033, 0.114, 0.011],
  ],
  ironwright: [
    [0.1, 0.333, 0.063, 0.315, -0.039, 0.226, -0.084, 0.137, 0.035],
    [0.083, 0.314, 0.025, 0.247, -0.078, 0.207, -0.131, 0.09, 0.031],
    [0.044, 0.303, -0.036, 0.267, -0.122, 0.206, -0.171, 0.085, 0.024],
    [0.098, 0.282, 0.055, 0.257, 0.012, 0.236, -0.019, 0.153, 0.021],
    [-0.058, 0.248, -0.122, 0.21, -0.153, 0.132, -0.168, 0.054, 0.013],
  ],
  pathfinder: [
    [0.045, 0.331, 0.033, 0.244, -0.015, 0.189, -0.046, 0.12, 0.028],
    [0.016, 0.324, -0.026, 0.275, -0.082, 0.161, -0.128, 0.101, 0.028],
    [-0.018, 0.303, -0.066, 0.237, -0.126, 0.161, -0.158, 0.152, 0.021],
    [0.045, 0.312, 0.037, 0.233, 0.07, 0.193, 0.061, 0.131, 0.025],
    [0.075, 0.307, 0.066, 0.22, 0.131, 0.154, 0.151, 0.113, 0.03],
    [0.011, 0.258, -0.01, 0.222, -0.031, 0.192, -0.034, 0.13, 0.009],
  ],
  runekeeper: [
    [-0.032, 0.313, -0.052, 0.231, -0.067, 0.199, -0.109, 0.141, 0.032],
    [-0.015, 0.326, -0.012, 0.241, 0.034, 0.171, 0.066, 0.134, 0.028],
    [-0.039, 0.287, -0.029, 0.236, -0.02, 0.193, -0.037, 0.16, 0.016],
    [0.011, 0.315, 0.036, 0.246, 0.1, 0.187, 0.129, 0.144, 0.028],
  ],
}

// Split only a few ends. The narrow companion rides the broad lock up
// to the brow, then curves away on a finer tangent across the temple.
const wisps = {
  marshal: [
    [-0.028, 0.218, -0.064, 0.166, -0.062, 0.117, -0.084, 0.093],
    [0.064, 0.212, 0.075, 0.167, 0.092, 0.138, 0.085, 0.114],
  ],
  ironwright: [
    [0.025, 0.234, -0.044, 0.198, -0.104, 0.159, -0.107, 0.121],
    [-0.109, 0.199, -0.151, 0.163, -0.164, 0.12, -0.18, 0.101],
  ],
  pathfinder: [
    [-0.03, 0.223, -0.033, 0.17, -0.075, 0.153, -0.07, 0.125],
    [0.078, 0.238, 0.081, 0.189, 0.129, 0.163, 0.147, 0.149],
  ],
  runekeeper: [[-0.017, 0.25, -0.037, 0.2, -0.075, 0.177, -0.077, 0.145]],
}

export function fringe(brush, head, alias) {
  if (alias === 'ironwright') {
    // Swept blades rise from the close-cut right temple and roll over
    // the crown before separating against the sky on the far side.
    for (const [depth, height, width] of [
      [0.032, 0.026, 0.039],
      [-0.027, 0.013, 0.031],
      [0.081, -0.018, 0.021],
    ]) {
      brush.ribbon(
        head,
        [
          [0.142, 0.261, depth + 0.062],
          [0.092, 0.344, depth + 0.076],
          [-0.004, 0.394 + height, depth + 0.052],
          [-0.102, 0.367 + height, depth + 0.052],
          [-0.191, 0.306 + height, depth + 0.039],
          [-0.229, 0.265 + height, depth + 0.014],
          [-0.238 + depth * 0.12, 0.223 + height * 1.6, depth + 0.007],
        ],
        width,
        1.24,
      )
    }
  }
  for (const coords of wisps[alias]) {
    const path = []
    for (let j = 0; j < coords.length; j += 2) {
      const x = coords[j],
        y = coords[j + 1]
      const z = 0.223 * Math.sqrt(1 - (x / 0.229) ** 2 - ((y - 0.108) / 0.267) ** 2)
      path.push([x, y, z + 0.024])
    }
    brush.ribbon(head, path, 0.009, 1.16)
  }
  designs[alias].forEach(([ax, ay, bx, by, cx, cy, dx, dy, width], i) => {
    brush.grid(
      head,
      4,
      14,
      (u, t) => {
        const q = 1 - t
        const x = q ** 3 * ax + 3 * q * q * t * bx + 3 * q * t * t * cx + t ** 3 * dx
        const y = q ** 3 * ay + 3 * q * q * t * by + 3 * q * t * t * cy + t ** 3 * dy
        const tx = q * q * (bx - ax) + 2 * q * t * (cx - bx) + t * t * (dx - cx)
        const ty = q * q * (by - ay) + 2 * q * t * (cy - by) + t * t * (dy - cy)
        const arch = Math.sin(Math.PI * t)
        const edge = ((2 * u - 1) * width * (0.28 * q + arch ** 0.83)) / Math.hypot(tx, ty)
        const px = x - edge * ty,
          py = y + edge * tx
        const skull = Math.sqrt(Math.max(0.015, 1 - (px / 0.222) ** 2 - ((py - 0.108) / 0.267) ** 2))
        const ridge = 1 - Math.abs(u - 0.44) / 0.56
        const lift = 0.018 * t + arch * (0.014 + 0.013 * ridge + 0.003 * (i % 3))
        return [px, py, 0.218 * skull + lift]
      },
      1,
      0.87 + (i % 3) * 0.18,
      170 + i,
    )
  })
}
