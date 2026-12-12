import { captainTurnback } from './road-mantles.mjs'
import { tailor } from './vestments.mjs'
import { Color, MathUtils } from 'three'
const black = 0x191827
const { lerp } = MathUtils
const mix = (a, b, t) => new Color(a).lerp(new Color(b), t).getHex()

function skirt(w, chest, { artist, scout, slim, order, ink, gold, accent }) {
  const bias = order % 2 ? 1 : -1
  for (const s of [-1, 1]) {
    const outer = s === bias
    const length = artist ? 0.88 : scout ? 0.59 : 0.8
    const cut = (u, t, offset = 0) => {
      const a = s * (0.67 + u * 2.47 + 0.15 * Math.sin(t * 3)) + 0.13 * bias
      const end = length * (0.36 + 0.59 * Math.sin(u * 2.3)) * (outer ? 1 : 0.8)
      const pleat = 0.014 * Math.cos(24 * u + t * 2) * t
      // Ease forward over the thigh without pushing the side seam into the wrist.
      const drop = end * t
      const hip = slim ? 0 : lerp(0.014, 0.003, MathUtils.smoothstep(drop, 0, 0.135))
      const depth = (slim ? 0.019 : 0.046) * MathUtils.smoothstep(drop, 0, 0.098)
      const r = 0.184 + 0.092 * t + pleat + offset
      return [(r + hip) * Math.sin(a), 0.058 - drop, (r - 0.06 + depth) * Math.cos(a) - 0.106 * t * t]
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
      const hem = long
        ? 0.694 + 0.217 * (1 - u) + 0.052 * Math.sin(6.71 * u + 0.8)
        : 0.337 + 0.206 * u + 0.055 * Math.sin(5.66 * u - 0.78)
      const pleat = t * (0.012 * Math.cos(u * 14 - 0.76 * t) + 0.013 * Math.sin(u * 9 + 1.75 * t))
      const radius = flare + rise + pleat + t ** 3 * 0.018 * Math.sin(21 * u + s)
      return [
        radius * Math.sin(a) + s * (long ? 0.064 : 0.006) * t * t,
        0.186 - t * (hem + 0.075 - 0.07 * Math.cos(3.6 * u)),
        (radius - 0.052) * Math.cos(a) - 0.092 * t * t,
      ]
    }
    foldedPanel(w, chest, panel, long ? 0x8f2d38 : 0x672432, 0x43232c, 0xd9bd90, 26)
    captainTurnback(w, chest, panel, long)
    // Fold a pale facing under the front hem. All layers sample the
    // same pattern so the fold follows the cloth through a long stride.
    const facing = (u, t, seam = 0) => {
      const lift = 0.011 * Math.sin(Math.PI * t)
      const [x, y, z] = panel(0.064 * u, t, seam + 0.005 + lift * (1 - u))
      const curl = -0.039 * t * t * (1 - u) * (long ? 1 : 0.42)
      // Curl inward and lift over the long panel's dark binding.
      const turn = long ? 0.005 * t * t - 0.23 * curl : 0.23 * curl
      return [x + s * curl, y + 0.029 * t * t * (1 - u), z + turn]
    }
    w.flexShell(chest, long ? 0xe4c7a7 : 0xa36347, 4, 16, facing, true)
    w.flexShell(chest, 0x442537, 1, 16, (u, t) => facing(0.074 * u, t, 0.003), true)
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
  const ink = 0x211c2a
  const hardware = tab ? 0xd4ac63 : 0xbbc4d1
  const flap = tab ? 0x61503e : 0x34354b
  // Pin the opening just below the fingers. The lower two corners taper
  // around the hip, with a raised fold and a soft return at each side.
  const cut = (u, v, depth = 0) => {
    const wide = tab ? 0.121 : 0.096
    const corner = Math.max(0, (v - 0.78) * 4) ** 2
    const across = u + (0.5 - u) * corner * (tab ? 0.39 : 0.16)
    const x = 0.123 + wide * across + 0.011 * v
    const y = 0.042 + 0.03 * u - (tab ? 0.114 : 0.148) * v + 0.005 * Math.sin(u * Math.PI)
    const bulge = Math.sin(across * Math.PI) * (0.012 + 0.008 * Math.sin(v * Math.PI))
    const z = 0.137 - (tab ? 0.086 : 0.065) * across + 0.041 * v + bulge + depth
    // The scout threads the pouch two belt loops inward, clear of the
    // swinging bracer. The smith's case hangs below the resting glove.
    return tab ? [side * (x - 0.06), y - 0.012, z + 0.019] : [side * x, y - 0.019, z]
  }
  const bottom = (u) => (tab ? 0.31 : 0.33) + (tab ? 0.22 : 0.087) * Math.sin(Math.PI * u)
  const flapPoint = (u, t, lift = 0) => {
    const v = lerp(-0.04, bottom(u), t)
    return cut(u, v, 0.014 + 0.006 * Math.sin(Math.PI * t) + lift)
  }
  w.shell(
    chest,
    (u, t) => mix(base, ink, 0.12 + 0.61 * t),
    9,
    10,
    (u, t) => cut(u, t),
    true,
  )
  for (const edge of [0, 1]) {
    w.shell(
      chest,
      (u, t) => mix(ink, base, 0.4 * Math.abs(u - 0.5)),
      4,
      9,
      (u, t) => {
        const p = cut(edge, t, -0.075 * u)
        p[0] += side * (edge === 0 ? 1 : -1) * 0.012 * Math.sin(Math.PI * u)
        return p
      },
      true,
    )
    w.shell(chest, ink, 3, 5, (u, t) => flapPoint(edge, t, -0.018 * u), true)
    w.shell(
      chest,
      tab ? 0xa88252 : 0x76728a,
      1,
      9,
      (u, t) => cut(edge ? 0.93 + 0.012 * u : 0.07 - 0.012 * u, t, 0.0015),
      true,
    )
  }
  w.shell(chest, ink, 8, 1, (u, t) => cut(u, 1, -0.075 * t), true)
  w.shell(chest, flap, 10, 5, (u, t) => flapPoint(u, t), true)
  w.shell(chest, ink, 10, 1, (u, t) => flapPoint(u, 1, -0.017 * t), true)
  w.shell(chest, base, 10, 4, (u, t) => flapPoint(u, 0, -0.089 * t), true)
  w.shell(chest, hardware, 10, 1, (u, t) => flapPoint(u, 0.889 + 0.025 * t, 0.001))
  // Saddle stitches stop short of the seam. The rigid metal clasp on the
  // tool case and the ranger's long webbing use different keeper shapes.
  for (let j = 0; j < 8; j++)
    w.shell(
      chest,
      hardware,
      1,
      1,
      (u, t) => flapPoint(0.053 + 0.114 * j + 0.061 * u, 0.78 + 0.021 * t, 0.0015),
      true,
    )
  const keeper = (u, t, d = 0) =>
    cut(0.5 + u * (tab ? 0.096 : 0.111), 0.258 + t * (tab ? 0.52 : 0.377), 0.024 + d)
  w.shell(chest, tab ? tab : 0x232435, 3, 6, (u, t) => keeper(2 * u - 1, t), true)
  const n = tab ? 8 : 6
  w.shell(chest, hardware, n, 3, (u, t) => {
    const a = 2 * Math.PI * u
    const r = [1, 0.94, 0.66, 0.55][Math.round(3 * t)]
    return keeper(
      1.34 * r * Math.sin(a),
      0.4 + 0.27 * r * Math.cos(a),
      0.002 + 0.004 * Math.sin(Math.PI * t),
    )
  })
  w.shell(chest, tab ? 0xb3c971 : 0x4fc0d8, n, 2, (u, t) =>
    keeper(
      0.79 * t * Math.sin(u * Math.PI * 2),
      0.4 + 0.16 * t * Math.cos(u * Math.PI * 2),
      0.011 - 0.008 * t,
    ),
  )
  if (!tab) {
    for (const t of [0.85, 0.94])
      w.shell(chest, hardware, 1, 1, (u, v) => keeper(u * 2 - 1, t + 0.033 * v, 0.001))
  }
  if (tab) {
    const tie = (u, t, d) => [
      side * (0.15 + 0.026 * u + 0.062 * t),
      0.043 - 0.397 * t + 0.012 * u,
      0.125 + 0.036 * t - 0.083 * t * t - 0.026 * u + d,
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
