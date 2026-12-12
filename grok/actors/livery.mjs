import { Color, MathUtils } from 'three'
const ivory = 0xf7f0e4,
  black = 0x191827,
  tau = 2 * Math.PI
const { lerp } = MathUtils
const mix = (a, b, t) => new Color(a).lerp(new Color(b), t).getHex()

// Use the same curved surface for the jacket, woven panels, piping and straps.
// This keeps their edges together as the rib cage narrows toward the belt.
function bodice(w, chest, { artist, scout, slim, order, ink, gold, accent, glow, cloth, skin }) {
  const court = order === 0 || order === 9,
    smith = order === 1
  const lining = artist ? ivory : court ? 0xede0c8 : ink
  const profile = [
    [-0.102, 0.15, 0.087],
    [0.008, 0.185, 0.113],
    [0.084, 0.16, 0.113],
    [0.145, 0.128, 0.098],
    [0.211, 0.115, 0.092],
    [0.283, 0.127, 0.095],
    [0.351, 0.154, 0.122],
    [0.409, 0.164, 0.138],
    [0.464, 0.156, 0.117],
    [0.502, 0.169, 0.096],
    [0.531, 0.174, 0.084],
    [0.572, 0.077, 0.065],
    [0.598, 0.061, 0.06],
  ]
  const at = (a, y, pad = 0) => {
    let j = 1
    while (j < profile.length - 1 && profile[j][0] < y) j++
    const l = profile[j - 1],
      r = profile[j]
    const t = (y - l[0]) / (r[0] - l[0])
    const x =
      lerp(l[1], r[1], t) * (slim ? 1 : 1.13 + 0.15 * Math.min(1, Math.max(0, (y - 0.19) * 3)))
    const z = lerp(l[2], r[2], t) * (slim ? 1 : 1.12)
    const front = Math.max(0, Math.cos(a))
    return [
      Math.sin(a) * (x + pad),
      y * (slim ? 1 : 1.053),
      Math.cos(a) * (z + pad) +
        (slim ? 0.033 : 0.004) *
          front *
          Math.exp(-((y - 0.399) ** 2) / 0.0045) *
          (0.43 + 0.57 * Math.sin(3 * a) ** 2),
    ]
  }
  const base = scout ? black : ink
  const shadow = mix(base, black, 0.68)
  w.shell(
    chest,
    (u, t) => mix(base, shadow, 0.42 + 0.39 * Math.cos(u * 11 * tau + t * 1.5)),
    40,
    32,
    (u, t) => at((u - 0.5) * tau, lerp(-0.102, 0.598, t)),
    true,
  )
  if (artist) {
    // Exposed shoulders curve into a narrow halter neckline.
    for (const side of [-1, 1]) {
      w.shell(
        chest,
        skin,
        18,
        10,
        (u, t) =>
          at(side * (0.77 + u * 1.66), lerp(0.463 + 0.041 * Math.cos(u * 6.28), 0.57, t), 0.005),
        true,
      )
    }
  }
  // Bias-cut lapels. Shift the seam and widen it independently on each side.
  for (const side of [-1, 1]) {
    const cut = (u, t, extra = 0) => {
      const inner = artist
        ? 0.055 + 0.095 * t ** 2
        : scout
          ? 0.04 + 0.57 * (1 - t)
          : 0.06 + 0.41 * t
      const outer =
        inner +
        (scout ? 0.52 : artist ? 1.3 : 0.92) *
          (0.26 + 0.74 * Math.sin(Math.PI * (0.08 + 0.67 * t))) *
          (artist ? 1 - 0.66 * t ** 5 : 1)
      const shift = (smith ? 0.54 : scout ? -0.39 : artist ? 0.24 : 0) * (1 - t)
      return at(
        side * lerp(inner, outer, u) + shift,
        lerp(0.153, 0.567, t),
        0.004 + extra + 0.006 * (1 - u),
      )
    }
    const panel = artist
      ? side < 0
        ? accent
        : mix(cloth, glow, 0.19)
      : scout
        ? side === 1
          ? accent
          : ink
        : court
          ? side === 1
            ? accent
            : cloth
          : side === 1
            ? accent
            : ink
    w.shell(
      chest,
      (u, t) =>
        mix(
          panel,
          black,
          0.105 +
            0.37 * u ** 3 +
            0.085 * Math.sin(11 * t + u) +
            0.12 * Math.sin(28 * t + 3 * u) ** 8,
        ),
      12,
      22,
      (u, t) => cut(u, t),
      true,
    )
    for (const [a, b, color] of [
      [0, 0.104, lining],
      [0.095, 0.139, gold],
      [0.91, 0.95, black],
    ]) {
      w.shell(chest, color, 2, 22, (u, t) => cut(lerp(a, b, u), t, 0.0025), color !== gold)
    }
    if (!artist) {
      for (let i = 0; i < 3; i++) {
        const y = 0.245 + i * 0.058
        const p = at(side * 0.15, y, 0.017)
        w.gem(chest, gold, p, [0.008, 0.008, 0.006])
      }
    } else {
      for (let i = 0; i < 3; i++)
        w.rod(
          chest,
          gold,
          at(-0.14, 0.425 + i * 0.029, 0.015),
          at(0.14, 0.459 + i * 0.029, 0.015),
          0.002,
        )
    }
  }
  // Hand laid braid and silk facing on the command uniform.
  if (court || artist) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const p = at(side * (0.54 + i * 0.083), 0.408 - i * 0.023, 0.022)
        const q = at(side * (0.64 + i * 0.083), 0.381 - i * 0.023, 0.024)
        w.rod(chest, gold, p, q, 0.001, 0.006)
        w.rod(chest, gold, q, at(side * (0.53 + i * 0.083), 0.351 - i * 0.023, 0.022), 0.006, 0.001)
      }
    }
  }
  if (court) {
    for (const side of [-1, 1]) {
      w.shell(
        chest,
        ivory,
        6,
        8,
        (u, t) =>
          at(
            side * (0.015 + u * (0.24 - 0.15 * t)),
            0.554 - t * (0.136 - 0.024 * u),
            0.019 + 0.016 * Math.sin(u * 3 + t),
          ),
        true,
      )
      w.shell(
        chest,
        black,
        2,
        8,
        (u, t) => at(side * (0.034 + u * 0.115), 0.54 - t * 0.164, 0.022 + 0.023 * Math.sin(t * 3)),
        true,
      )
    }
  }
  // High neckline, enamel pendant and collar points.
  const cy = slim ? 0.574 : 0.599
  w.rod(chest, ink, [0, cy - 0.006, 0], [0, cy + 0.037, 0], 0.074, 0.06, 'textile', 24)
  w.rod(chest, gold, [0, cy + 0.031, 0], [0, cy + 0.036, 0], 0.063, 0.062, false, 24)
  for (const s of [-1, 1]) {
    w.shell(
      chest,
      scout ? accent : artist ? ink : lining,
      6,
      8,
      (u, t) =>
        at(
          s * (0.045 + u * 0.61 + 0.27 * t),
          0.561 - 0.063 * t * (1 - u * 0.46) + 0.025 * u,
          0.013,
        ),
      true,
    )
  }
  const jewel = (x, y, z, r) => {
    w.ring(chest, gold, [x, y, z], r, 0.0035)
    w.gem(chest, glow, [x, y, z + 0.003], [r * 0.64, r * 0.88, 0.008], null, true)
  }
  jewel(0, cy - 0.022, 0.102, 0.017)
  w.rod(chest, gold, [0, cy - 0.033, 0.108], [0, cy - 0.088, 0.162], 0.004, 0.001)
  if (artist) {
    for (const side of [-1, 1]) {
      const x = side * 0.113
      w.ring(chest, gold, [x, 0.474, 0.122], 0.017, 0.003)
      w.gem(chest, glow, [x, 0.474, 0.122], [0.008, 0.011, 0.006], null, true)
      w.rod(chest, gold, [x, 0.456, 0.122], [x, 0.391, 0.171], 0.002)
      w.gem(chest, glow, [x, 0.39, 0.171], [0.005, 0.018, 0.006], null, true)
    }
  }
  if (smith) {
    // Upright collar with a turned edge. Straps anchor at the left shoulder.
    for (const side of [-1, 1]) {
      const band = (u, t, pad = 0) => {
        const a = side * (0.72 + u * 2.42)
        return [
          Math.sin(a) * (0.103 + 0.019 * t + pad),
          0.539 + t * (0.114 + 0.04 * u),
          Math.cos(a) * (0.119 + 0.009 * t + pad),
        ]
      }
      w.shell(chest, ink, 18, 3, (u, t) => band(u, t), true)
      w.shell(chest, gold, 18, 1, (u, t) => band(u, 0.889 + 0.031 * t, 0.002))
    }
  }
  // The outer cross-strap belongs to the field uniforms.
  if (smith || scout) {
    const strap = (u, t, pad) => at(-1.08 + 1.86 * t + u * 0.29, 0.163 + 0.381 * t, pad)
    w.shell(chest, black, 4, 22, (u, t) => strap(u, t, 0.021), true)
    for (const s of [0, 0.95]) w.shell(chest, gold, 1, 22, (u, t) => strap(s + u * 0.05, t, 0.023))
    for (const y of [0.39, 0.47, 0.55]) {
      const p = strap(0.52, y, 0.022)
      w.rod(
        chest,
        gold,
        [p[0] - 0.013, p[1] + 0.011, p[2] + 0.004],
        [p[0] + 0.013, p[1] - 0.011, p[2] + 0.005],
        0.003,
      )
    }
    const tab = strap(0.5, 0.74, 0.026)
    jewel(...tab, 0.021)
  }
  const band = (color, y, h, k, offset) => {
    w.shell(
      chest,
      color,
      40,
      4,
      (u, t) => at(u * tau, y + h * t + k * Math.sin(tau * u), offset),
      color !== gold,
    )
  }
  band(black, 0.083, 0.102, 0.017, 0.012)
  band(accent, 0.144, 0.031, 0.017, 0.016)
  band(gold, 0.171, 0.005, 0.017, 0.018)
  band(ink, 0.064, 0.042, -0.036, 0.019)
  band(gold, 0.064, 0.004, -0.036, 0.021)
  const buckle = at(-0.17, 0.102, 0.031)
  jewel(...buckle, 0.032)
  for (const side of [-1, 1]) {
    let start = at(side * 0.96, 0.114, 0.026)
    for (let i = 1; i <= 12; i++) {
      const t = i / 12
      const p = at(side * (0.96 - 0.89 * t), 0.112 - 0.078 * Math.sin(t * Math.PI), 0.027)
      w.rod(chest, gold, start, p, 0.0025)
      start = p
    }
  }
}

function skirt(w, chest, { artist, scout, slim, order, ink, gold, accent, cloth }) {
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
    // Contrasting short overskirt, with a varying cutaway revealing the leg.
    const top = (u, t, offset = 0) => {
      const a = s * u * Math.PI
      const r = 0.201 + 0.039 * t + 0.008 * Math.sin(u * 31) * t + offset
      return [
        Math.sin(a) * r,
        0.063 - t * ((slim ? 0.283 : 0.203) + 0.071 * s * bias * Math.sin(a * s) + 0.04 * u),
        Math.cos(a) * (r - 0.053) - 0.003 * t,
      ]
    }
    w.flexShell(chest, outer && artist ? cloth : ink, 32, 6, (u, t) => top(u, t), true)
    w.flexShell(chest, gold, 32, 1, (u, t) => top(u, 0.944 + 0.018 * t, 0.003))
  }
  // Double silk drop, with gilt edging and a kite-shaped end.
  const x = bias * 0.121
  w.ring(chest, gold, [x, 0.061, 0.138], 0.024, 0.005)
  for (const s of [-1, 1]) {
    const tape = (u, t) => [
      x + 0.02 * s + 0.048 * t * bias + (u - 0.5) * 0.034,
      0.044 - t * (s === 1 ? 0.402 : 0.314) + 0.025 * t * Math.abs(u - 0.5),
      0.143 + 0.044 * t + 0.021 * Math.sin(t * 4),
    ]
    w.flexShell(chest, s > 0 ? accent : ivory, 4, 9, tape, true)
    w.flexShell(chest, gold, 1, 9, (u, t) => {
      const [a, b, c] = tape(0.16 + u * 0.1, t)
      return [a, b, c + 0.002]
    })
  }
}

export function livery(w, chest, mantle, style) {
  bodice(w, chest, style)
  skirt(w, chest, style)
  const { scout, artist, order, accent, gold, cloth } = style
  if (!artist) shoulder(w, chest, style)
  // Unequal back panels give the silhouette a distinct direction in motion.
  for (const s of [-1, 1]) {
    const long = s === (order % 2 ? 1 : -1)
    const width = long ? (scout ? 0.061 : artist ? 0.112 : 0.149) : 0.044
    const length = (long ? 1.13 : 0.76) * (scout ? 0.74 : 1)
    const scarf = (u, t, offset = 0) => [
      s *
        (0.084 +
          0.127 * t +
          0.039 * Math.sin(t * 4) +
          (u - 0.5) * width * 2 * (0.12 + 0.97 * Math.sin(t * 1.76))),
      -0.043 - t * length + 0.17 * t * t * (u - 0.5),
      -0.009 -
        0.201 * Math.sin(t * 1.68) -
        0.061 * Math.sin(u * Math.PI) * Math.sin(1.7 * t) +
        offset,
    ]
    const pin = scarf(0.5, 0, -0.005)
    w.ring(mantle, gold, pin, 0.023, 0.004)
    w.gem(mantle, style.glow, pin, [0.013, 0.017, 0.009], null, true)
    w.flexShell(
      mantle,
      (u, t) =>
        mix(long ? accent : cloth, black, 0.04 + 0.27 * Math.cos(8 * u - 2 * t) ** 4 + 0.22 * t),
      12,
      13,
      (u, t) => scarf(u, t),
      true,
    )
    if (long) {
      // Narrow woven chevrons stay on the same bending surface as the cloth.
      for (const row of [0.42, 0.46, 0.8]) {
        w.flexShell(mantle, gold, 12, 1, (u, t) =>
          scarf(0.13 + 0.7 * u, row + 0.09 * (1 - Math.abs(2 * u - 1)) + 0.008 * t, -0.006),
        )
      }
      w.flexShell(mantle, gold, 1, 13, (u, t) => scarf(0.068 + 0.02 * u, t, -0.004))
    }
    w.flexShell(mantle, gold, 1, 13, (u, t) => scarf(0.88 + 0.031 * u, t, -0.004))
  }
}

// A fitted half cape for the command uniform, a short padded yoke for
// the artisan and a folded travelling cowl for the scouts.
function shoulder(w, chest, { order, slim, gold, glow, scout, accent, ink }) {
  const side = order === 1 || order % 2 === 0 ? -1 : 1
  const white = order === 0 || order === 2 || order === 9
  const outer = scout ? 0xbdd6ba : white ? ivory : accent
  const span = scout ? 0.097 : 0.159
  const y = slim ? 0.565 : 0.596
  const seam = (u, v, bias = 0) => {
    const a = lerp(0.45, 3.28, u)
    const end = (span + 0.14 * Math.sin(2.5 * u)) * v
    const r = 0.11 + 0.207 * Math.sin(v * Math.PI * 0.62) ** 0.69 + bias
    return [
      side * Math.sin(a) * r,
      y - end + 0.043 * v * Math.sin(6 * u) + 0.093 * Math.sin(v * Math.PI) * Math.sin(a) ** 4,
      Math.cos(a) * (0.102 + 0.085 * Math.sin(v * Math.PI * 0.75) + bias),
    ]
  }
  const folds = (u, t) =>
    mix(outer, ink, 0.09 + 0.18 * Math.cos(u * 31 + t * 2) ** 4 + 0.21 * t * t)
  w.shell(chest, folds, 28, 10, (u, t) => seam(u, t), true)
  for (const [color, a, b] of [
    [ink, 0.798, 0.965],
    [gold, 0.88, 0.908],
    [gold, 0.708, 0.73],
  ]) {
    w.shell(
      chest,
      color,
      32,
      2,
      (u, t) => seam(u, lerp(a, b, t), 0.002 + (color === gold ? 0.003 : 0)),
      color === ink,
    )
  }
  w.shell(chest, gold, 1, 16, (u, t) => seam(u * 0.012, t, 0.003))
  const [x, cy, z] = seam(0.067, 0.354, 0.009)
  w.ring(chest, gold, [x, cy, z], 0.031, 0.005)
  w.gem(chest, ink, [x, cy, z], [0.027, 0.027, 0.011])
  w.gem(chest, glow, [x, cy, z + 0.012], [0.01, 0.019, 0.006], null, true)
  for (let k = 0; k < 2; k++) {
    let last = [x, cy, z]
    for (let i = 1; i <= 16; i++) {
      const t = i / 16
      const next = [
        x + side * (0.129 + 0.014 * k) * t,
        cy - 0.081 * t - (0.054 + 0.025 * k) * Math.sin(t * Math.PI),
        z + 0.057 * Math.sin(t * Math.PI) - 0.03 * t,
      ]
      w.rod(chest, gold, last, next, 0.0028)
      last = next
    }
  }
}
