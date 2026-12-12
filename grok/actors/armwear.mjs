import { Color, MathUtils } from 'three'

const { lerp, smoothstep } = MathUtils
const tau = 2 * Math.PI
const shadow = 0x211d2e,
  ivory = 0xf5e4d1,
  silver = 0xe2deed,
  brass = 0xe2ba70
const tint = (a, b, t) => new Color(a).lerp(new Color(b), t).getHex()

// Ground fabric, facing, piping and inlay follow the jacket palette. The
// two sides can share a swatch without wearing the same cut of sleeve.
const silks = {
  2: [0x3b422f, 0x697649, brass, 0x9fe276],
  3: [0x372848, 0xf2e0d1, 0xe8d8fd, 0xb280ef],
  4: [0x366374, 0xa8e0df, silver, 0x78edff],
  7: [0x371c2e, 0x9b1c3d, brass, 0xf55269],
  8: [0x3d2554, 0x764c97, brass, 0x9581ff],
  9: [0x75564b, ivory, brass, 0xbb87f5],
  10: [0x213e35, 0xc59244, brass, 0x7de4bc],
  11: [0x7f354e, 0xe599a4, ivory, 0xffded2],
}

// Fit the exact arm profile used by the skin mesh. Evaluate at the
// sloping hem's height, not at the midpoint of an entire horizontal ring.
function armRadius(cap, y) {
  const i = cap.findIndex(([h]) => h <= y)
  const [top, a] = cap[i - 1]
  const [base, b] = cap[i]
  return lerp(a, b, (top - y) / (top - base))
}

export function armwear(w, arm, side, tile, cap, shoulder) {
  const [cloth, face, edge, inlay] = silks[tile]
  const wing = tile === 4 && side === 1
  const folded = (tile === 3 && side === 1) || tile === 9 || tile === 10
  const flared = wing || folded || (tile === 11 && side === -1)
  const cross = tile === 2 || tile === 7 || (tile === 11 && !flared)
  const compass = tile === 8
  const span = flared ? 0.08 : compass ? 0.05 : tile === 4 ? 0.021 : cross ? 0.034 : 0.031
  const base = flared ? -0.081 : compass ? -0.136 : -0.124
  const fall = cross
    ? tile === 2
      ? 0.027
      : 0.034
    : flared
      ? 0.018
      : compass
        ? side * 0.016
        : -0.012
  const around = (a, y, lift) => {
    const r = armRadius(cap, y) * shoulder + lift
    return [Math.sin(a) * r, y, Math.cos(a) * r * 1.112]
  }
  const clasp = tile === 2 ? -0.71 : tile === 7 ? 0.21 : 0.55
  const seam = (a) => base - fall * Math.sin(a * side - clasp)
  const band = (u, t, lift = 0) => {
    const a = u * tau
    const outside = smoothstep(side * Math.sin(a), -0.7, 0.91)
    const drape = flared
      ? outside *
        (wing ? 0.039 + 0.042 * Math.max(0, Math.sin(3 * a + 0.2)) : tile === 11 ? 0.018 : 0.054) *
        t
      : 0
    const point = tile === 10 ? 0.034 * outside * (1 - Math.abs(Math.cos(a))) : 0
    const pleat = Math.cos(6 * a - 1.6 * t)
    const ease = flared ? outside * (0.018 + 0.007 * pleat) * t * t : 0
    return around(a, seam(a) - span * t - drape - point * t, 0.0035 + ease + lift)
  }
  const wash = (u, t) => {
    const tone = flared ? face : cloth
    const crease = Math.cos(6 * tau * u - 1.6 * t)
    return tint(tone, shadow, flared ? 0.2 - 0.14 * crease + 0.1 * t : 0.1 + 0.27 * t)
  }
  w.shell(arm, wash, 24, flared ? 5 : 2, band, true)
  w.shell(arm, edge, 24, 1, (u, t) => band(u, 0.04 + t * (flared ? 0.035 : 0.085), 0.001))
  w.shell(arm, shadow, 24, 1, (u, t) => band(u, 0, -0.004 * t), true)
  w.shell(arm, cloth, 24, 1, (u, t) => band(u, 1, -0.004 * t), true)
  if (flared) {
    // The overlapping facing is narrow at the front and fans out behind the outer arm.
    w.shell(arm, cloth, 24, 1, (u, t) => band(u, 0.88 + 0.12 * t, 0.0009), true)
    w.shell(arm, edge, 24, 1, (u, t) => band(u, 0.91 + 0.021 * t, 0.002))
    const flap = (u, t, lift = 0) => {
      const a = u * tau
      const sweep = 0.31 + 0.19 * Math.sin(a * side - 1.12)
      return band(u, t * sweep, 0.0025 + 0.004 * t + lift)
    }
    w.shell(arm, wing ? silver : cloth, 24, 3, flap, true)
    w.shell(arm, shadow, 24, 1, (u, t) => flap(u, 1, -0.007 * t), true)
    w.shell(arm, edge, 24, 1, (u, t) => flap(u, 0.9 + 0.1 * t, 0.001))
  }
  if (cross || compass) {
    const wrap = (u, t, lift = 0) => {
      const a = tau * u
      const y = base - 0.006 + fall * Math.sin(a * side - clasp) - t * (compass ? 0.012 : 0.024)
      return around(a, y, 0.006 + lift)
    }
    w.shell(arm, face, 24, 2, wrap, true)
    for (const rim of [0, 1]) w.shell(arm, cloth, 24, 1, (u, t) => wrap(u, rim, -0.0065 * t), true)
    w.shell(arm, edge, 24, 1, (u, t) => wrap(u, 0.81 + 0.15 * t, 0.001))
  }
  // Set the clasp into both folds. The scout turns this arm inward by
  // over a radian when standing at ease, so bring the buckle forward.
  const pin = (u, v, lift = 0) => {
    const t = (v - 0.5) * 2
    const spread = tile === 2 || tile === 9 ? 1 : Math.max(0.03, 1 - Math.abs(t))
    const a = (clasp + (u - 0.5) * spread * (compass ? 0.76 : tile === 2 ? 0.42 : 0.5)) * side
    return around(
      a,
      base - (flared ? 0.014 : span / 2) - t * (compass ? 0.029 : 0.019),
      (flared ? 0.01 : 0.008) + lift,
    )
  }
  w.shell(arm, cloth, 2, 1, (u, t) => pin(u, 0.44, -0.006 * t), true)
  w.shell(arm, edge, 4, 2, pin)
  w.shell(
    arm,
    tile === 2 ? shadow : inlay,
    4,
    2,
    (u, t) => pin(0.16 + 0.68 * u, 0.14 + 0.72 * t, 0.0015),
    true,
  )
  if (tile === 2) w.shell(arm, brass, 3, 1, (u, t) => pin(0.22 + 0.72 * u, 0.42 + 0.12 * t, 0.0023))
}

export function bracer(w, hand, side, tile, forearm) {
  const [cloth, face, edge] = silks[tile]
  const narrow = tile === 2 || tile === 7
  const wing = tile === 4
  const long = tile === 3 || tile === 9 || tile === 11
  const scroll = tile === 3 && side > 0
  const petal = tile === 11
  const clasp = tile === 10 || tile === 9
  // The panel follows the glove's tapered surface in forearm coordinates.
  // Bias-cut cuffs overlap the wrist on the outside, away from the grip.
  const panel = (u, t, lift = 0) => {
    const sweep = narrow ? 0.43 : wing ? 0.33 : long ? -0.36 : 0
    const a = lerp(-0.63, 2.93, u) + sweep * (t - 0.5)
    const peak = 1 - Math.abs(2 * u - 1)
    const arch = Math.sin(u * Math.PI)
    let drop
    if (wing) drop = 0.19 + 0.25 * peak + 0.31 * Math.abs(Math.sin(3 * u * Math.PI)) * arch
    else if (scroll) drop = 0.24 + 0.24 * arch + 0.17 * Math.cos(u * Math.PI)
    else if (petal) drop = 0.29 + 0.29 * arch + 0.13 * Math.sin(u * Math.PI * 5) * arch
    else if (narrow) drop = 0.13 + 0.2 * (tile === 2 ? 1 - u : peak)
    else if (clasp) drop = 0.16 + (long ? 0.52 : 0.32) * Math.min(1, 1.65 * peak)
    else drop = 0.12 + (long ? 0.68 : 0.47) * peak
    const v = 0.119 + t * drop + 0.016 * Math.cos(u * Math.PI)
    return forearm(0.5 + (side * a) / tau, v, 0.0028 + lift)
  }
  const paint = (u, t) =>
    tint(wing || long ? face : cloth, shadow, 0.13 + t * 0.14 + 0.11 * Math.cos(6 * Math.PI * u))
  const across = wing || petal ? 24 : 16
  w.shell(hand, paint, across, 6, panel, true)
  w.shell(hand, cloth, across, 1, (u, t) => panel(u, 0.81 + 0.19 * t, 0.0016), true)
  w.shell(hand, edge, across, 1, (u, t) => panel(u, 0.835 + 0.045 * t, 0.0028), true)
  const stripe = (start, drift, tone, width, from, to) => {
    w.shell(
      hand,
      tone,
      2,
      6,
      (u, t) => panel(start + t * drift + (u - 0.5) * width, lerp(from, to, t), 0.0016),
      true,
    )
  }
  if (narrow) {
    // Two slim keepers, with a tipped tongue on the front edge.
    stripe(0.28, 0, face, 0.081, 0, 0.96)
    stripe(0.49, 0, edge, 0.025, 0.05, 0.79)
    return
  }
  const line = long ? cloth : edge
  if (wing) {
    for (const n of [-1, 1]) stripe(0.5, n * 0.21, cloth, 0.024, 0.06, 0.74)
  } else {
    stripe(0.42, 0, line, 0.021, 0.025, 0.82)
    if (!petal) stripe(0.48, 0, edge, 0.013, 0, 0.83)
  }
  // Small four-pointed threadwork repeated from the chest or the cape.
  const glyph = (u, t, lift) => {
    const x = (u - 0.5) * (0.18 - 0.17 * Math.abs(t * 2 - 1))
    return panel(wing ? 0.5 + x : 0.435 + x, 0.102 + 0.45 * t, lift)
  }
  w.shell(hand, line, 4, 2, (u, t) => glyph(u, t, 0.0025), true)
  w.shell(hand, edge, 4, 2, (u, t) => glyph(0.16 + 0.68 * u, 0.21 + 0.58 * t, 0.0038), true)
}
