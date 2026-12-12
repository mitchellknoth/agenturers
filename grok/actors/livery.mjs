// Cut each class's outer garment to a different silhouette. Piping, clasps
// and the lining follow the same curved cloth surface at camera distance.
export function livery(w, { kind, chest, mantle, ink, cloth, lining, gold, glow, pearl, leather }) {
  const scout = kind === 'ranger',
    mage = kind === 'seer'
  const panel = (u, t, relief = 0) => {
    const start = scout ? -0.88 : mage ? -1.18 : -0.31
    const arc = scout ? 3.3 : mage ? 2.75 : 3.77
    const a = start + arc * u
    const breadth = (0.15 + 0.205 * Math.sin(t * 1.9)) * (mage ? 1.06 : 1)
    const scallop = 0.035 * Math.cos(u * 17)
    return [
      Math.sin(a) * (breadth + relief),
      0.045 - t * (scout ? 0.31 : mage ? 0.42 : 0.53) + t * t * (0.13 * u + scallop),
      0.1 + Math.cos(a) * (0.121 + 0.119 * Math.sin(t * 1.9) + relief),
    ]
  }
  w.shell(mantle, scout ? lining : cloth, 24, 7, (u, t) => panel(u, t), true)
  w.shell(mantle, gold, 24, 1, (u, t) => panel(u, 0.875 + t * 0.026, 0.003))
  w.shell(mantle, pearl, 24, 1, (u, t) => panel(u, 0.926 + t * 0.074, 0.002), true)
  for (let j = 1; j <= 8; j++) {
    const u = j / 10
    w.shell(
      mantle,
      j % 2 ? lining : gold,
      2,
      3,
      (s, t) => panel(u + (s - 0.5) * 0.035 * Math.sin(Math.PI * t), 0.67 + t * 0.16, 0.005),
      true,
    )
  }
  const sash = (u, t) => {
    const x = 0.215 - 0.418 * t + (u - 0.5) * 0.055
    return [
      x,
      0.546 - 0.387 * t,
      0.15 + 0.045 * Math.sin(Math.PI * t) - 0.04 * (Math.abs(x) / 0.21) ** 2,
    ]
  }
  w.shell(chest, scout ? leather : mage ? lining : ink, 4, 10, sash, true)
  w.shell(chest, gold, 1, 10, (u, t) => {
    const p = sash(0.12 + u * 0.08, t)
    p[2] += 0.002
    return p
  })
  for (const side of [-1, 1]) {
    const hand = chest.getObjectByName('hand' + side)
    if (mage) {
      for (let i = 0; i < 3; i++)
        w.rod(
          hand,
          gold,
          [side * 0.065, -0.177, i * 0.034 - 0.036],
          [side * 0.084, -0.32 - 0.05 * (i % 2), i * 0.042 - 0.032],
          0.006,
          0.003,
        )
      w.gem(hand, glow, [side * 0.084, -0.37, 0.005], [0.014, 0.037, 0.015], null, true)
    } else {
      w.plate(
        hand,
        leather,
        [
          [-0.051, -0.025],
          [0.053, -0.025],
          [0.061, -0.145],
          [0, -0.199],
          [-0.052, -0.15],
        ],
        0.065,
        0.027,
      )
      w.rod(hand, gold, [-0.046, -0.057, 0.087], [0.048, -0.077, 0.089], 0.009, 0.008)
    }
  }
  if (scout) {
    for (let i = 0; i < 2; i++) {
      w.gem(chest, leather, [-0.178 - i * 0.02, 0.09 - i * 0.1, 0.086], [0.067, 0.064, 0.054])
      w.rod(
        chest,
        gold,
        [-0.215, 0.092 - i * 0.1, 0.126],
        [-0.153, 0.092 - i * 0.1, 0.14],
        0.009,
        0.009,
      )
    }
    for (let i = 0; i < 3; i++) {
      const x = 0.14 + 0.041 * i
      w.rod(mantle, leather, [x, -0.49, -0.159], [x + 0.07, 0.22 + i * 0.034, -0.156], 0.012, 0.01)
      w.gem(
        mantle,
        pearl,
        [x + 0.07, 0.22 + i * 0.034, -0.156],
        [0.028, 0.064, 0.013],
        [0, 0, -0.23],
        'textile',
      )
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const t = i / 8,
        x = -0.195 + 0.27 * t,
        y = 0.48 - 0.079 * Math.sin(Math.PI * t) - 0.064 * t
      w.gem(chest, gold, [x, y, 0.184], [0.018, 0.011, 0.011])
    }
    w.gem(mantle, gold, [0, -0.16, -0.233], [0.089, 0.105, 0.021], [0, 0, 0.22])
    w.gem(mantle, glow, [0, -0.16, -0.255], [0.041, 0.066, 0.014], null, true)
  }
}
