import { Color } from 'three'

// Cut each class's outer garment to a different silhouette. Piping, clasps
// and the lining follow the same curved cloth surface at camera distance.
export function livery(w, { kind, chest, mantle, ink, cloth, lining, gold, glow, pearl, leather }) {
  const scout = kind === 'ranger',
    mage = kind === 'seer'
  // A biased cut leaves the weapon shoulder clear. Cording and the turned
  // hem are sampled from the same folded surface so they follow the mantle.
  const silk = new Color(pearl),
    dye = new Color(cloth),
    shadow = new Color(lining)
  const drape = (u, t, lift = 0) => {
    const a = (mage ? -0.95 : -0.5) + u * (scout ? 3.94 : 4.33)
    const drop = (mage ? 0.6 : scout ? 0.41 : 0.49) * (0.38 + 0.62 * Math.sin(u * Math.PI) ** 1.6)
    const pleat = 0.022 * Math.cos(u * 23 - t * 0.9) * t
    const flare = Math.sin(t * 1.53)
    const r = 0.151 + 0.248 * flare + pleat + lift
    return [
      Math.sin(a) * r,
      0.086 - drop * t + 0.039 * t * Math.cos(u * 10),
      0.099 + Math.cos(a) * (0.134 + 0.152 * flare + pleat + lift),
    ]
  }
  const linen = silk.clone().lerp(dye, scout ? 0.16 : mage ? 0.1 : 0.08)
  // Show the dyed facing beneath the staggered pale hem.
  w.shell(mantle, cloth, 30, 7, (u, t) => drape(u, t * 1.16, -0.012), true)
  w.shell(mantle, gold, 30, 1, (u, t) => drape(u, 1.115 + 0.018 * t, -0.01))
  w.shell(
    mantle,
    (u, t) =>
      silk
        .copy(linen)
        .lerp(shadow, 0.07 + 0.22 * t * (0.5 + 0.5 * Math.cos(u * 23 - t * 0.9)) ** 2)
        .getHex(),
    36,
    9,
    drape,
    true,
  )
  w.shell(mantle, ink, 36, 1, (u, t) => drape(u, 0.77 + 0.095 * t, 0.003), true)
  w.shell(mantle, gold, 36, 1, (u, t) => drape(u, 0.78 + 0.023 * t, 0.006))
  w.shell(mantle, gold, 36, 1, (u, t) => drape(u, 0.947 + 0.036 * t, 0.004))
  for (let i = 0; i < 7; i++) {
    const start = 0.1 + i * 0.124
    w.shell(
      mantle,
      cloth,
      3,
      5,
      (u, t) =>
        drape(start + 0.045 * t + (u - 0.5) * 0.024 * Math.sin(Math.PI * t), 0.65 + 0.1 * t, 0.006),
      true,
    )
  }
  // A sprig for the scout, a star for the caster and a chevron for the
  // captain are worked into the front in two thread colors.
  const thread = (color, u0, t0, u1, t1, bend, width) => {
    w.shell(mantle, color, 1, 7, (u, t) =>
      drape(
        u0 + (u1 - u0) * t + Math.sin(Math.PI * t) * bend,
        t0 + (t1 - t0) * t + (u - 0.5) * width * (0.3 + 0.7 * Math.sin(Math.PI * t)),
        0.008,
      ),
    )
  }
  const threadInk = new Color(cloth).lerp(new Color(gold), 0.26).getHex()
  const middle = 0.16
  if (scout) {
    thread(threadInk, 0.075, 0.54, 0.25, 0.25, 0.004, 0.03)
    for (let i = 0; i < 3; i++) {
      const u = 0.102 + i * 0.048,
        t = 0.5 - i * 0.08
      thread(threadInk, u, t, u + 0.015, t - 0.12, -0.02, 0.054)
      thread(gold, u, t, u + 0.067, t - 0.026, 0.012, 0.044)
    }
  } else {
    for (const side of [-1, 1]) {
      thread(threadInk, middle, 0.22, middle + side * 0.083, 0.43, side * 0.012, 0.044)
      thread(gold, middle + side * 0.083, 0.43, middle, mage ? 0.63 : 0.55, -side * 0.015, 0.042)
      thread(threadInk, middle, 0.29, middle + side * 0.049, 0.42, 0, 0.03)
    }
    thread(gold, middle, 0.17, middle, 0.59, 0.008, 0.029)
  }
  // Narrow standing collar, layered shoulder clasp and a chain pinned to
  // the outer cloth. All are fused to the coat's existing rigid batch.
  const collar = (u, t) => {
    const a = 0.48 + u * 5.27
    return [
      Math.sin(a) * (0.126 + 0.024 * t),
      0.59 + t * (0.145 + 0.035 * (1 - Math.cos(a))),
      Math.cos(a) * (0.125 + 0.017 * t),
    ]
  }
  w.shell(chest, ink, 24, 4, collar, true)
  w.shell(chest, gold, 24, 1, (u, t) => collar(u, 0.94 + 0.06 * t))
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    const p = drape(0.08 + 0.28 * t, 0.52 + 0.18 * Math.sin(t * Math.PI), 0.012)
    w.rod(
      mantle,
      gold,
      [p[0] - 0.014, p[1] + 0.005, p[2]],
      [p[0] + 0.014, p[1] - 0.005, p[2]],
      0.008,
      0.007,
      false,
      5,
    )
  }
  const boss = drape(0.083, 0.48, 0.026)
  w.gem(mantle, gold, boss, [0.042, 0.062, 0.023])
  w.gem(mantle, glow, [boss[0], boss[1], boss[2] + 0.017], [0.02, 0.036, 0.014])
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
    // Double wrap the upper sleeve. These curved edges follow the arm
    // through a draw or cast, where a plateau on the torso would shear.
    const sleeve = chest.getObjectByName('arm' + side)
    const wrap = (u, t) => {
      const a = u * Math.PI * 2
      return [0.104 * Math.sin(a), -0.097 - 0.07 * t + 0.031 * Math.cos(a), 0.102 * Math.cos(a)]
    }
    w.shell(sleeve, cloth, 16, 2, wrap, true)
    w.shell(sleeve, gold, 16, 1, (u, t) => wrap(u, 0.79 + 0.13 * t), true)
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
