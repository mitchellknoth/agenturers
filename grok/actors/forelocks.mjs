// Horizontal guides for a cubic sweep down the brow, then tip height
// and half breadth. The part and the fall are different for each cut.
const sweeps = {
  marshal: [
    [0.004, -0.072, -0.097, -0.147, 0.107, 0.026],
    [0.012, -0.073, -0.039, -0.092, 0.138, 0.024],
    [0.014, -0.044, 0.019, 0.045, 0.122, 0.018],
    [0.018, 0.071, 0.053, 0.121, 0.116, 0.026],
  ],
  glasswing: [
    [0.054, 0.002, -0.079, -0.054, 0.126, 0.028],
    [0.046, -0.029, -0.154, -0.139, 0.103, 0.023],
    [0.071, 0.01, 0.071, 0.022, 0.112, 0.029],
    [0.052, 0.096, 0.063, 0.118, 0.143, 0.022],
  ],
  runekeeper: [
    [-0.028, -0.08, -0.094, -0.127, 0.109, 0.024],
    [-0.021, -0.063, -0.035, -0.053, 0.143, 0.024],
    [-0.019, 0.013, -0.014, 0.008, 0.086, 0.02],
    [-0.01, 0.061, 0.042, 0.112, 0.121, 0.032],
  ],
  goldveil: [
    [-0.043, -0.152, -0.073, -0.152, 0.09, 0.027],
    [-0.035, -0.126, -0.063, -0.092, 0.117, 0.039],
    [-0.029, -0.048, 0.063, 0.004, 0.089, 0.034],
    [-0.02, 0.105, 0.061, 0.155, 0.101, 0.041],
  ],
  pathfinder: [
    [0.026, -0.091, -0.101, -0.157, 0.097, 0.026],
    [0.035, -0.045, 0.022, -0.074, 0.119, 0.031],
    [0.047, 0.068, -0.012, 0.043, 0.108, 0.023],
    [0.066, 0.134, 0.095, 0.159, 0.085, 0.029],
  ],
}

export function forelocks(brush, head, alias) {
  const locks = sweeps[alias]
  if (!locks) return
  locks.forEach(([a, b, c, d, tip, width], i) => {
    function blade(u, t) {
      const q = 1 - t
      const arc = Math.sin(Math.PI * t)
      const center = q ** 3 * a + 3 * q * t * (q * b + t * c) + t ** 3 * d
      const spread = width * (0.05 * q + 0.88 * arc ** 1.12) * (1 - 0.28 * t)
      const edge = (2 * u - 1) * spread
      const x = center + edge
      const y = 0.366 * q + tip * t + edge * (d - a) * 3.2
      const skull = Math.sqrt(Math.max(0.015, 1 - (x / 0.253) ** 2 - ((y - 0.108) / 0.295) ** 2))
      const lift =
        (alias === 'goldveil' ? 0.061 : 0.039) * q ** 2 -
        0.071 * q ** 21 +
        (0.012 + 0.003 * i) * arc +
        0.004 * Math.sin(Math.PI * u) * arc
      return [x, y, 0.243 * skull + lift]
    }
    brush.grid(head, 4, 16, blade, 1, 1, 460 + i)
    if (i === 1) return
    const side = i === 2 ? -1 : Math.sign(d - a)
    // Peel a much finer tip off the shoulder of the main lock. Its
    // first section sits inside the blade so a turn cannot detach it.
    brush.grid(
      head,
      1,
      12,
      (u, t) => {
        const spread = (u - 0.5) * 0.29 * (1 - t * t)
        const p = blade(0.5 + side * 0.33 + spread, 0.32 + 0.6 * t)
        p[0] += side * (i === 0 ? 0.03 : 0.038) * t * t
        p[1] += (i === 0 ? -0.008 : 0.012) * t
        p[2] += 0.006 * Math.sin(Math.PI * t) - 0.005 * t * t - 0.003 * (1 - t)
        return p
      },
      1,
      0.87,
      470 + i,
    )
  })
}
