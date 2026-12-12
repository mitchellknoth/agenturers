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

// Tailored panels are fixed at the belt. The same sampling function builds
// the lining, the fabric and its binding, so all three share the bend.
function foldedPanel(w, chest, sample, base, lining, trim, width = 12) {
  const shade = (u, t) =>
    new Color(base)
      .multiplyScalar(
        0.74 + 0.12 * Math.sin(u * 9 + t * 2) + 0.19 * (1 - t) + 0.08 * Math.cos(13 * u - t),
      )
      .getHex()
  w.flexShell(chest, shade, width, 16, (u, t) => sample(u, t, 0), true)
  w.flexShell(chest, lining, 2, 16, (u, t) => sample(0.057 * u, t, 0.0021), true)
  w.flexShell(chest, trim, 1, 16, (u, t) => sample(0.052 + 0.019 * u, t, 0.0035), true)
  w.flexShell(chest, lining, width, 1, (u, t) => sample(u, 0.984 + 0.016 * t, 0.0021), true)
}

function longCoat(w, chest) {
  for (const s of [-1, 1]) {
    const long = s > 0
    const panel = (u, t, rise) => {
      // Start inside the jacket. Ease over the belt before the tails part.
      const attach = 1 - MathUtils.smoothstep(t, 0, long ? 0.117 : 0.176)
      const start = long ? 0.59 - 0.34 * attach : 0.91 - 0.09 * attach
      const a = s * (lerp(start, 3.06, u) - 0.17 * t)
      const flare = 0.211 - 0.064 * attach + 0.042 * t + 0.048 * t * t
      const hem = long ? 0.74 + 0.158 * (1 - u) : 0.36 + 0.21 * u
      const pleat = t * (0.012 * Math.cos(u * 14 - 0.76 * t) + 0.013 * Math.sin(u * 9 + 1.75 * t))
      const radius = flare + rise + pleat
      return [
        radius * Math.sin(a) + s * (long ? 0.064 : 0.006) * t * t,
        0.186 - t * (hem + 0.075 - 0.07 * Math.cos(3.6 * u)),
        (radius - 0.052) * Math.cos(a) - 0.092 * t * t,
      ]
    }
    foldedPanel(w, chest, panel, long ? 0x8f2d38 : 0x672432, 0x43232c, 0xd9bd90, 26)
    if (long)
      for (const start of [0.82, 0.875]) {
        w.flexShell(
          chest,
          0xc39d71,
          18,
          1,
          (u, t) => panel(u * 0.52, start + 0.102 * u + 0.013 * t, 0.004),
          true,
        )
      }
  }
}

// A single belt pouch has side gussets and a separate flap over the front.
// Its upper edge follows the belt rather than the forward knee.
function pouch(w, chest, side, base, tab) {
  const cut = (u, v, depth = 0) => {
    const x = 0.12 + 0.104 * u + 0.018 * v
    const z = 0.154 - 0.077 * u + 0.033 * v + depth
    return [side * x, 0.059 + 0.029 * u - 0.135 * v, z]
  }
  const ink = 0x2d2831
  w.shell(chest, base, 5, 5, (u, t) => cut(u, t, 0.015 * Math.sin(Math.PI * u)), true)
  for (const edge of [0, 1]) w.shell(chest, ink, 1, 4, (u, t) => cut(edge, t, -0.086 * u), true)
  w.shell(chest, ink, 4, 1, (u, t) => cut(u, 1, -0.086 * t), true)
  w.shell(
    chest,
    0x756054,
    6,
    4,
    (u, t) => cut(u, -0.055 + (0.38 + 0.15 * Math.sin(Math.PI * u)) * t, 0.021),
    true,
  )
  w.shell(chest, 0x41393c, 6, 1, (u, t) => cut(u, -0.055, 0.021 - 0.096 * t), true)
  w.shell(chest, 0xa19573, 6, 1, (u, t) =>
    cut(u, 0.32 + 0.15 * Math.sin(Math.PI * u) + 0.013 * t, 0.022),
  )
  const at = (u, v) => cut(0.5 + 0.165 * u, 0.46 + 0.132 * v, 0.027)
  const corners = [at(-1, 0), at(0, 1), at(1, 0), at(0, -1)]
  for (let j = 0; j < 4; j++) w.rod(chest, 0xe2d5ae, corners[j], corners[(j + 1) % 4], 0.003)
  if (tab) {
    const tie = (u, t, d) => [
      side * (0.21 + 0.026 * u + 0.041 * t),
      0.055 - 0.397 * t + 0.012 * u,
      0.106 + 0.036 * t - 0.083 * t * t - 0.026 * u + d,
    ]
    foldedPanel(w, chest, tie, tab, ink, 0x968875, 3)
    w.flexShell(chest, 0xc9ca6c, 3, 1, (u, t) => tie(u, 0.84 + 0.052 * t, 0.003), true)
  }
}
function finishCut(w, chest, style) {
  if (style.order === 0) longCoat(w, chest)
  else if (style.order === 1) pouch(w, chest, -1, 0x4d4958, null)
  else if (style.order === 2) pouch(w, chest, -1, 0x554940, 0x8d8961)
  else if (style.order !== 3) skirt(w, chest, style)
}

export function livery(w, chest, mantle, style) {
  tailor(w, chest, mantle, style)
  finishCut(w, chest, style)
}
