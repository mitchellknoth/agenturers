// Horizontal guides for a cubic sweep down the brow, then tip height
// and half breadth. The part and the fall are different for each cut.
const sweeps = {
  marshal: [
    [0.004, -0.094, -0.056, -0.179, 0.129, 0.042],
    [0.012, -0.062, 0.022, -0.107, 0.101, 0.031],
    [0.014, -0.046, 0.069, 0.008, 0.144, 0.023],
    [0.018, 0.122, 0.016, 0.162, 0.105, 0.039],
  ],
  glasswing: [
    [0.054, 0.002, -0.079, -0.054, 0.126, 0.028],
    [0.046, -0.029, -0.154, -0.139, 0.103, 0.023],
    [0.071, 0.01, 0.071, 0.022, 0.112, 0.029],
    [0.052, 0.096, 0.063, 0.118, 0.143, 0.022],
  ],
  runekeeper: [
    [-0.028, -0.114, -0.057, -0.161, 0.128, 0.038],
    [-0.021, -0.126, 0.022, -0.093, 0.123, 0.035],
    [-0.019, 0.017, -0.039, 0.014, 0.091, 0.033],
    [-0.01, 0.093, -0.036, 0.124, 0.119, 0.045],
  ],
  goldveil: [
    [-0.043, -0.166, -0.106, -0.188, 0.076, 0.035],
    [-0.035, -0.065, -0.009, -0.121, 0.11, 0.033],
    [-0.029, 0.061, 0.066, -0.006, 0.102, 0.043],
    [-0.02, 0.086, 0.06, 0.166, 0.113, 0.037],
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
  const swept = ['marshal', 'runekeeper', 'goldveil'].includes(alias)
  if (swept) {
    // Root the temple sections under the cap and follow the plane above the ear.
    const gold = alias === 'goldveil'
    // Leave the right temple free for Goldveil’s clasp.
    for (const side of gold ? [-1] : [-1, 1]) {
      const path = [
        [side * 0.056, 0.338, 0.083],
        [side * 0.111, 0.332, 0.119],
        [side * 0.164, 0.286, 0.148],
        [side * 0.204, 0.216, 0.137],
        [side * 0.231, 0.145, 0.091],
        [side * 0.246, 0.086, 0.036],
        [side * 0.242, 0.035, -0.022],
        [side * 0.237, -0.032, -0.079],
      ]
      if (alias === 'marshal') {
        // Cover the ear between the crown and the moving locks.
        brush.ribbon(head, [
          [side * 0.16, 0.21, 0.073],
          [side * 0.223, 0.123, 0.051],
          [side * 0.239, 0.026, 0.006],
          [side * 0.227, -0.061, -0.060],
          [side * 0.196, -0.101, -0.135],
        ], 0.055, 0.86)
      }
      brush.ribbon(head, path, gold ? 0.021 : 0.026, 1.08)
    }
  }
  locks.forEach(([a, b, c, d, tip, width], i) => {
    function blade(u, t) {
      const q = 1 - t
      const arc = Math.sin(Math.PI * t)
      const center = q ** 3 * a + 3 * q * t * (q * b + t * c) + t ** 3 * d
      const spread = swept
        ? width * (0.07 * q + Math.sin(Math.PI * t ** (i === 2 ? 1.28 : 1.13)) ** 0.86) * (1 - 0.56 * t ** 3)
        : width * (0.05 * q + 0.88 * arc ** 1.12) * (1 - 0.28 * t)
      const edge = (2 * u - 1) * spread
      const x = center + edge
      const y = 0.366 * q + tip * t + edge * (d - a) * 3.2
      const skull = Math.sqrt(Math.max(0.015, 1 - (x / 0.253) ** 2 - ((y - 0.108) / 0.295) ** 2))
      const lift =
        (alias === 'goldveil' ? 0.061 : 0.039) * q ** 2 -
        0.071 * q ** 21 +
        (0.012 + 0.003 * i) * arc +
        0.004 * Math.sin(Math.PI * u) * arc
      const roll = swept ? 0.006 * arc * Math.sin(Math.PI * u) - 0.027 * q ** 3 - 0.007 * t ** 4 : 0
      return [x, y, 0.243 * skull + lift + roll]
    }
    // The second set of four material lanes carries the tapered highlight.
    const tone = swept ? [0.91, 1.08, 1.14, 1.03][i] : 1
    brush.grid(head, 4, 16, blade, 1, tone, (swept ? 464 : 460) + i)
    if (swept) {
      const side = i === 3 ? 1 : -1
      brush.grid(head, 2, 14, (u, t) => {
        const p = blade(0.5 + side * 0.25 + (u - 0.5) * 0.34 * Math.sin(Math.PI * t), 0.31 + 0.66 * t)
        p[0] += side * t * t * (i === 2 ? -0.028 : 0.038) * Math.sin(2.7 * t - 0.58)
        p[1] += (i === 2 ? 0.024 : -0.013) * t
        p[2] += 0.01 * Math.sin(Math.PI * t) - 0.005 * (1 - t)
        return p
      }, 1, 1.12, 470 + i)
      return
    }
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
