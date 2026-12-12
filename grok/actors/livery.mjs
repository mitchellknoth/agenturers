import { tailor } from './vestments.mjs'
import { Color, MathUtils } from 'three'
const black = 0x191827
const { lerp } = MathUtils
const mix = (a, b, t) => new Color(a).lerp(new Color(b), t).getHex()

function skirt(w, chest, { artist, scout, order, ink, gold, accent }) {
  const bias = order % 2 ? 1 : -1
  for (const s of [-1, 1]) {
    const outer = s === bias
    const length = artist ? 0.88 : scout ? 0.59 : 0.8
    const cut = (u, t, offset = 0) => {
      const a = s * (0.67 + u * 2.47 + 0.15 * Math.sin(t * 3)) + 0.13 * bias
      const end = length * (0.36 + 0.59 * Math.sin(u * 2.3)) * (outer ? 1 : 0.8)
      const pleat = 0.014 * Math.cos(24 * u + t * 2) * t
      const r = 0.184 + 0.092 * t + pleat + offset
      return [r * Math.sin(a), 0.058 - end * t, (r - 0.06) * Math.cos(a) - 0.106 * t * t]
    }
    const clothColor = outer ? accent : ink
    w.flexShell(
      chest,
      (u, t) => mix(clothColor, black, 0.12 + 0.18 * (1 + Math.cos(24 * u + t * 2)) + 0.19 * t),
      32,
      10,
      (u, t) => cut(u, t),
      true,
    )
    for (const [a, b, c] of [
      [0, 0.036, black],
      [0.037, 0.044, gold],
      [0.151, 0.164, gold],
    ])
      w.flexShell(chest, c, 1, 12, (u, t) => cut(lerp(a, b, u), t, 0.003))
    w.flexShell(chest, gold, 32, 1, (u, t) => cut(u, 0.94 + t * 0.012, 0.003))
  }
}

export function livery(w, chest, mantle, style) {
  tailor(w, chest, mantle, style)
  skirt(w, chest, style)
}
