import { Color, MathUtils } from 'three'

const { lerp, smoothstep } = MathUtils
const pi = Math.PI
const bone = 0xffedd0,
  ink = 0x201c2c,
  gold = 0xe3bb6a,
  pearl = 0xf5effa
const tint = (a, b, t) => new Color(a).lerp(new Color(b), t).getHex()

// Each collar uses the fitted jacket as its dress form. Height is relative
// to its base at the neck, with positive angles around the wearer's left.
const borders = [
  [0xefe3d4, gold],
  [0x303447, 0xa8b9c7],
  [0x586237, gold],
  [0x281f35, 0xded1f5],
  [0x3d818d, pearl],
  [0x693e2c, gold],
  [0xdad4cc, 0x344894],
  [0x7a1835, gold],
  [0x302541, gold],
  [bone, gold],
  [0x264b47, gold],
  [0xb9757c, bone],
  [0x782835, gold],
]
export function collar(w, chest, tile, neck, wrap, front, hasYoke) {
  const [cloth, edge] = borders[tile]
  const knot = tile === 2 || tile === 7 || tile === 12
  const lace = tile === 3 || tile === 8 || tile === 11
  const stitch = tile === 4 || tile === 9 || tile === 10
  const outer = (u, t, offset = 0) => {
    const a = (u - 0.5) * 2 * pi
    const x = Math.sin(a),
      c = Math.cos(a)
    const notch = 1 - smoothstep(Math.abs(a), 0, 0.64)
    const facing = smoothstep(c, 0.26, 1)
    let top, bottom
    let thickness = 0.006
    let rise = 0
    switch (tile) {
      case 0: // Marshal • folded court collar
        top = 0.027 - 0.013 * notch
        bottom = -0.009 - 0.015 * facing
        break
      case 1: // Ironwright • side closure
        top = 0.023 - 0.018 * smoothstep(x, -0.44, 0.44) * facing
        bottom = -0.014 - (0.017 + 0.018 * notch - 0.010 * x) * facing
        break
      case 2: // Pathfinder • hood gathered at the left shoulder
        rise = 0.0085 * smoothstep(-x, 0.05, 0.68)
        top = 0.016 - 0.009 * x - 0.014 * facing
        bottom = -0.012 - 0.043 * facing + 0.004 * x
        break
      case 3: // Runekeeper • pointed gorget with a pearl edging
        thickness = 0.01
        rise = 0.0035
        top = 0.009 - 0.006 * facing
        bottom = top - 0.02 - 0.014 * notch
        break
      case 4: // Glasswing • high wave
        thickness += 0.002 * t
        top = 0.017 + 0.016 * x - 0.028 * notch
        bottom = -0.017 - 0.022 * notch
        break
      case 5:
        top = 0.018 + 0.006 * x
        bottom = -0.026 - 0.028 * notch
        break
      case 6:
        top = 0.021 - 0.026 * notch
        bottom = -0.029 - 0.019 * x * facing
        break
      case 7: // Thorn • cowl
        top = 0.02 + 0.017 * x - 0.013 * facing
        bottom = -0.027 - 0.057 * facing
        break
      case 8:
        top = 0.008 - 0.011 * x - 0.018 * facing
        bottom = top - 0.017 - 0.012 * facing
        break
      case 9:
        top = 0.021 - 0.028 * notch
        bottom = -0.03 - 0.03 * notch
        break
      case 10: // Goldveil • deep binding around the revers
        thickness = 0.009 + 0.01 * t
        rise = 0.002
        top = 0.014 - 0.017 * notch
        bottom = -0.024 + 0.003 * x
        break
      case 11: // Augur • asymmetric silk necklet
        top = -0.001 - 0.008 * x - 0.021 * facing
        bottom = top - 0.014
        break
      default:
        top = 0.027 - 0.024 * notch
        bottom = -0.027 - 0.047 * facing
    }
    const ridge = Math.sin(pi * t)
    const folds = knot ? 0.006 * ridge * Math.sin(2.8 * pi * t + x * 1.65) : 0.002 * ridge
    const depth = offset + (knot ? 0.009 + ridge * 0.006 : thickness) + folds
    const height = lerp(top, bottom, t)
    const point = wrap(a, neck + height, depth)
    // Continue the high side beyond the final ring instead of folding
    // several samples onto the same plane.
    point[1] += Math.max(0, height - 0.022)
    // Let the binding ride over the shoulder roll.
    point[1] += rise * x * x * t
    return point
  }
  const bands = knot ? 10 : lace ? 3 : 6
  const color = (u, t) => {
    const fall = 0.08 + 0.23 * (1 - t)
    const facing = 0.5 + 0.5 * Math.cos(2 * pi * (u - 0.5))
    const shade = knot
      ? 0.22 + 0.19 * Math.sin(2.8 * pi * t + 1.65 * Math.sin(2 * pi * (u - 0.5)))
      : fall
    if (tile === 1) {
      const crease = t - 0.52 - 0.29 * Math.sin(u * 2 * pi)
      return tint(0x4c536c, ink, 0.18 + 0.42 * t + 0.31 * Math.exp(-45 * crease ** 2))
    }
    return tint(cloth, ink, shade + 0.14 * (1 - facing))
  }
  w.shell(chest, color, 36, bands, outer, true)
  // Roll the free edge in toward the neck. The piping is attached to
  // the same cross sections as the outside, including the tips.
  w.shell(
    chest,
    tint(cloth, ink, 0.42),
    36,
    1,
    (u, t) => {
      const [x, y, z] = outer(u, 0)
      const r = 1 - (lace ? 0.13 : 0.27) * t
      return [x * r, y - 0.0035 * t, z * r]
    },
    true,
  )
  if (hasYoke || tile === 1)
    w.shell(
      chest,
      tint(cloth, ink, 0.34),
      36,
      1,
      (u, t) => {
        const [x, y, z] = outer(u, 1, -(tile === 10 ? 0.02 : 0.012) * t)
        return [x, y - 0.006 * t, z]
      },
      true,
    )
  // Where the collar bends around a yoke, seat trim on the actual
  // triangles. Resampling the curve here can bury it inside the fold.
  const hem = (u, t) => {
    if (!hasYoke && tile !== 1) return outer(u, t, 0.001)
    const row = t * bands
    const i = Math.floor(row)
    const a = outer(u, i / bands, 0.0012)
    const b = outer(u, (i + 1) / bands, 0.0012)
    return [
      lerp(a[0], b[0], row - i),
      lerp(a[1], b[1], row - i) + 0.00045,
      lerp(a[2], b[2], row - i),
    ]
  }
  const border = (at, width, c) => w.shell(chest, c, 36, 1, (u, t) => hem(u, at + width * t))
  border(lace ? 0.72 : 0.89, lace ? 0.24 : tile === 1 ? 0.049 : 0.084, edge)
  if (stitch || tile === 3 || tile === 1) border(0.012, 0.07, edge)
  if (knot) border(0.42, 0.055, tint(cloth, ink, 0.48))

  // Turn the two corners of a dress shirt over the lining. Each folded
  // tip is anchored to the actual front surface on both sides.
  if (tile === 0 || tile === 9) {
    for (const side of [-1, 1]) {
      const folded = (u, t, lift = 0) => {
        const base = tile === 0 ? 0.078 : 0.058
        const x = side * lerp(0.009 + 0.044 * u, base + 0.007 * u, t)
        const y = neck - lerp(0.007 + 0.01 * u, (tile === 0 ? 0.061 : 0.078) + 0.014 * (1 - u), t)
        return front(x, y, 0.008 + 0.005 * u + 0.014 * Math.sin(t * pi) + lift)
      }
      w.shell(
        chest,
        (u, t) => tint(bone, 0x653f49, 0.05 + 0.35 * u + 0.13 * t),
        5,
        8,
        (u, t) => folded(u, t),
        true,
      )
      w.shell(chest, edge, 1, 8, (u, t) => folded(u * 0.072, t, 0.001))
    }
  }
  if (tile === 1 || tile === 5 || tile === 6 || tile === 12) {
    const left = tile === 5 || tile === 1 ? -1 : 1
    const closure = (u, t, lift = 0) =>
      outer(0.5 + left * (0.059 + 0.05 * u - 0.053 * t), 0.06 + 0.85 * t, 0.002 + lift)
    w.shell(chest, tint(cloth, ink, 0.26), 3, 8, (u, t) => closure(u, t), true)
    w.shell(chest, edge, 1, 8, (u, t) => closure(0.09 * u, t, 0.001))
    for (const t of [0.28, 0.72])
      w.gem(chest, tile === 1 ? pearl : gold, closure(0.5, t, 0.003), [0.0045, 0.0045, 0.0045])
  }

  // Finish the narrow straps underneath the actual fold. A single
  // horizontal end leaves a cut-off strip above a low or sloping neck.
  return (x) => {
    let left = 0.25,
      right = 0.75
    for (let i = 0; i < 12; i++) {
      const u = (left + right) * 0.5
      if (outer(u, 0.51)[0] < x) left = u
      else right = u
    }
    return outer((left + right) * 0.5, 0.51)[1]
  }
}
