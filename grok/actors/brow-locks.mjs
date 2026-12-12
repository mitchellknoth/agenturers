// Root and tip x, tip height, breadth, and the lateral bend of the sweep.
// The high roots meet the existing part; the pointed ends land above or
// between the eyebrows, in front of the fitted lining.
const patterns = {
  glasswing: [
    [0.078, -0.153, 0.072, 0.039, -0.035],
    [0.064, -0.093, 0.117, 0.044, -0.058],
    [0.084, -0.034, 0.145, 0.03, -0.043],
    [0.104, 0.033, 0.124, 0.035, -0.035],
    [0.117, 0.083, 0.133, 0.024, -0.019],
  ],
  ironwright: [
    [0.077, -0.147, 0.09, 0.031, 0.001],
    [0.084, -0.09, 0.137, 0.044, 0.019],
    [0.115, -0.025, 0.151, 0.026, 0.03],
    [0.119, 0.042, 0.164, 0.019, 0.038],
  ],
  watchtower: [
    [-0.066, -0.148, 0.086, 0.032, -0.037],
    [-0.037, -0.099, 0.135, 0.04, -0.043],
    [-0.026, -0.025, 0.095, 0.038, 0.041],
    [-0.004, 0.056, 0.139, 0.031, 0.047],
    [0.013, 0.127, 0.084, 0.035, 0.041],
  ],
  aegis: [
    [-0.006, -0.153, 0.083, 0.039, -0.039],
    [0.053, -0.088, 0.127, 0.045, -0.009],
    [0.105, -0.011, 0.111, 0.041, 0.049],
    [0.126, 0.072, 0.149, 0.031, 0.037],
  ],
  augur: [
    [-0.071, -0.149, 0.089, 0.031, -0.043],
    [-0.079, -0.085, 0.143, 0.037, -0.046],
    [-0.041, 0.003, 0.127, 0.041, 0.036],
    [0.012, 0.07, 0.146, 0.036, 0.043],
    [0.058, 0.139, 0.073, 0.028, 0.026],
  ],
}

// The edge is eased back at the temples and settles to the head above
// the eyes. A few unequal scallops break the lining between the locks.
export function hasBrowCut(alias) {
  return Object.hasOwn(patterns, alias)
}

export function hairlineEdge(alias, a) {
  const cut = patterns[alias]
  if (!cut) return 0
  const part = cut[0][0] * 4
  const front = Math.max(0, Math.cos(a)) ** 0.72
  const flow = a - part + 0.12 * Math.sin(3 * a)
  return front * (0.032 + 0.075 * Math.sin(8 * flow) + 0.041 * Math.sin(13 * flow + 0.8))
}

export function browLocks(brush, head, alias) {
  const locks = patterns[alias]
  if (!locks) return false
  locks.forEach(([root, tip, low, width, curve], i) => {
    const point = (u, t) => {
      const arc = Math.sin(Math.PI * t)
      const span = width * (0.21 * (1 - t) + arc ** 0.81) * (1 - 0.48 * t)
      const curl = curve * (0.51 + 0.29 * Math.sin(1.7 * i)) * t ** 3
      const center = root + (tip - root) * t + curve * arc * (1 - 0.42 * t) + curl
      const x = center + (2 * u - 1) * span
      const y = 0.292 + (low - 0.292) * t + (2 * u - 1) * span * (root - tip) * 3.4
      const skull = Math.sqrt(Math.max(0.018, 1 - (x / 0.232) ** 2 - ((y - 0.108) / 0.287) ** 2))
      const bevel = arc * (0.005 + 0.009 * Math.sin(Math.PI * u))
      const loft = alias === 'ironwright' ? 0.024 : 0.005
      return [x, y, 0.228 * skull - 0.002 + bevel + (0.003 + loft) * t + loft * arc]
    }
    brush.grid(head, 3, 14, point, 1, 0.98 + 0.036 * Math.sin(2.1 * i), 310 + i)
    // Two shorter points share the sweep until they clear the lining.
    // Some locks stay whole so the lower edge does not form a comb.
    if (i === 1 || i === locks.length - 1) {
      const side = Math.sign(curve)
      brush.grid(
        head,
        2,
        9,
        (u, t) => {
          const along = 0.54 + 0.39 * t
          const p = point(0.5 + side * 0.28 + (u - 0.5) * 0.34 * Math.sin(Math.PI * t), along)
          const free = t * t
          p[0] += side * 0.017 * free
          p[1] -= 0.018 * free
          p[2] += 0.003 * Math.sin(Math.PI * t) + 0.003 * free
          return p
        },
        1,
        1.045,
        330 + i,
      )
    }
  })
  return true
}
