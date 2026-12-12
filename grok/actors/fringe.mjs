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
    [0.044, 0.303, -0.046, 0.267, -0.153, 0.178, -0.16, 0.068, 0.022],
    [0.098, 0.282, 0.093, 0.205, 0.036, 0.179, -0.009, 0.108, 0.017],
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
    [-0.032, 0.313, -0.036, 0.235, -0.072, 0.18, -0.115, 0.105, 0.023],
    [-0.015, 0.326, -0.038, 0.249, 0.019, 0.165, 0.011, 0.093, 0.022],
    [-0.039, 0.287, -0.029, 0.236, -0.02, 0.193, -0.037, 0.16, 0.016],
    [0.011, 0.315, 0.048, 0.259, 0.089, 0.148, 0.137, 0.113, 0.025],
  ],
}

// Split only a few ends. The narrow companion rides the broad lock up
// to the brow, then curves away on a finer tangent across the temple.
const wisps = {
  marshal: [
    [-0.028, 0.218, -0.064, 0.166, -0.062, 0.117, -0.084, 0.093],
    [0.064, 0.232, 0.075, 0.178, 0.117, 0.134, 0.13, 0.094],
    [-0.076, 0.218, -0.114, 0.176, -0.148, 0.128, -0.152, 0.064],
  ],
  ironwright: [
    [0.025, 0.234, -0.044, 0.198, -0.104, 0.159, -0.107, 0.121],
    [-0.076, 0.216, -0.133, 0.17, -0.162, 0.111, -0.158, 0.078],
  ],
  pathfinder: [
    [-0.03, 0.223, -0.033, 0.17, -0.075, 0.153, -0.07, 0.125],
    [0.078, 0.238, 0.081, 0.189, 0.129, 0.163, 0.147, 0.149],
  ],
  runekeeper: [
    [-0.017, 0.25, -0.037, 0.2, -0.073, 0.162, -0.09, 0.127],
    [-0.088, 0.249, -0.131, 0.207, -0.154, 0.14, -0.141, 0.083],
    [0.068, 0.225, 0.114, 0.167, 0.143, 0.123, 0.142, 0.099],
  ],
}

export function fringe(brush, head, alias) {
  for (const coords of wisps[alias]) {
    const path = []
    for (let j = 0; j < coords.length; j += 2) {
      const x = coords[j],
        y = coords[j + 1]
      const z = 0.223 * Math.sqrt(1 - (x / 0.229) ** 2 - ((y - 0.108) / 0.267) ** 2)
      path.push([x, y, z + 0.024])
    }
    brush.ribbon(head, path, 0.007, 1.12)
  }
  designs[alias].forEach(([ax, ay, bx, by, cx, cy, dx, dy, width], i) => {
    function blade(u, t) {
      const q = 1 - t
      const x = q ** 3 * ax + 3 * q * q * t * bx + 3 * q * t * t * cx + t ** 3 * dx
      const y = q ** 3 * ay + 3 * q * q * t * by + 3 * q * t * t * cy + t ** 3 * dy
      const tx = q * q * (bx - ax) + 2 * q * t * (cx - bx) + t * t * (dx - cx)
      const ty = q * q * (by - ay) + 2 * q * t * (cy - by) + t * t * (dy - cy)
      const arch = Math.sin(Math.PI * t)
      // Twist the last third of the hem onto a thinner curved edge.
      const feather = t * t * (0.22 + 0.22 * Math.sin(i * 1.8))
      const taper = (0.28 * q + arch ** 0.88) * (1 - feather)
      const edge = (2 * u - 1) * width * taper / Math.hypot(tx, ty)
      const tip = t ** 3 * (1 + .25 * Math.sin(i * 2.3))
      const px = x - edge * ty + tip * (i % 2 ? -0.012 : 0.009),
        py = y + edge * tx - tip * (0.013 + 0.007 * (i % 3))
      const skull = Math.sqrt(Math.max(0.015, 1 - (px / 0.222) ** 2 - ((py - 0.108) / 0.267) ** 2))
      const ridge = Math.sin(Math.PI * u) ** 1.25
      const lift = 0.026 * t + arch * (0.031 + 0.005 * ridge + 0.004 * (i % 3))
      return [px, py, 0.218 * skull + lift]
    }
    brush.grid(head, 4, 20, blade, 1, 0.96 + (i % 3) * 0.065, 170 + i)
    // A few sections separate in the lower sweep. Follow one edge of the
    // broad lock up to the split, then turn the taper back towards the temple.
    if (i === 1 || i === 3 || (alias === 'marshal' && i === 4)) {
      const side = dx < 0 ? -1 : 1
      brush.grid(head, 2, 13, (u, t) => {
        const along = .44 + .51*t
        const breadth = .18 * Math.sin(Math.PI*t) * (2*u - 1)
        const point = blade(.5 + side*.22 + breadth, along)
        const peel = t*t*(3 - 2*t)
        point[0] += side * (.027 + .009*(i%2)) * peel
        point[1] += (.013 + .011*(i%3)) * peel
        point[2] += .005 * Math.sin(Math.PI*t) + .006*peel
        return point
      }, 1, 1.12, 263+i)
    }
  })
}
