// The pattern pieces share the open/closed palm parameterization so a seam
// follows the hand around a handle. v runs from the cuff to the knuckles.
const tau = Math.PI * 2
const bell = (x) => Math.exp(-x * x)

export function glovePalm(
  w,
  hand,
  side,
  { order, skin, leather, bare, closed, wristDepth, metal },
) {
  // y, width, depth, pad offset. The thumb-side pad rolls forwards while
  // the dorsal metacarpals stay shallow above the finger roots.
  const rings = [
    [-0.202, 0.029, 0.029, 0],
    [-0.23, 0.026, 0.023, 0],
    [-0.248, 0.028, 0.022, 0],
    [-0.264, 0.034, 0.021, 0.001],
    [-0.283, 0.039, 0.018, 0.004],
    [-0.3, 0.037, 0.014, 0.005],
    [-0.306, 0.03, 0.012, 0.007],
    [-0.31, 0.014, 0.007, 0.008],
    [-0.312, 0.001, 0.001, 0.008],
  ]
  function surface(fold, u, v, lift = 0) {
    const t = v * (rings.length - 1),
      i = Math.min(Math.floor(t), rings.length - 2)
    const f = t - i,
      a = u * tau,
      sx = Math.sin(a),
      sz = Math.cos(a)
    function row(j) {
      if (fold) return closed(u, j / (rings.length - 1))
      const [y, width, depth, pad] = rings[j]
      return [width * sx, y, depth * sz + pad + wristDepth(y)]
    }
    const lo = row(i),
      hi = row(i + 1)
    const p = lo.map((n, k) => n + f * (hi[k] - n))
    const ball = bell((v - 0.48) / 0.23) * Math.max(0, -sx * side) * Math.max(0, sz)
    const knuckles = bell((v - 0.62) / 0.12) * Math.max(0, -sz) * (0.5 + 0.5 * Math.cos(sx * 11.5))
    p[0] += lift * sx - side * 0.0033 * ball
    p[2] += lift * sz + 0.0047 * ball - 0.0028 * knuckles
    return p
  }
  function piece(color, cols, rows, patch) {
    const sample = (fold) => (u, v) => surface(fold, ...patch(u, v))
    w.shell(hand, color, cols, rows, sample(false), color === skin ? 'skin' : true, closed ? sample(true) : undefined)
  }
  piece(bare ? skin : leather, 16, 8, (u, v) => [u, v, 0])
  const turn = order === 0 ? 0.055 : order === 2 ? -0.045 : 0.018
  function cuff(u) {
    const dorsal = (1 - Math.cos(tau * u)) / 2
    return bare
      ? 0.13 + 0.13 * dorsal * dorsal + 0.058 * side * Math.sin(tau * u)
      : 0.148 + 0.098 * dorsal + turn * side * Math.sin(tau * u)
  }
  // A shaped leather turnover covers the top of the bare wrist too.
  piece(bare ? 0x554455 : leather, 16, 2, (u, v) => [u, 0.072 + (cuff(u) - 0.072) * v, 0.0017])
  piece(bare ? 0x76637d : 0x73665f, 16, 1, (u, v) => [u, cuff(u) - 0.011 + v * 0.014, 0.0021])
  // The thumb valley and the crease beneath the knuckles are visible in
  // the captain’s offered palm. They curl with the grip on the leather.
  piece(bare ? 0xb67e74 : 0x50454a, 1, 6, (u, v) => [
    1 - side * (0.1 + 0.07 * Math.sin(Math.PI * v)) + (u - 0.5) * 0.013 * Math.sin(Math.PI * v),
    0.3 + 0.32 * v,
    0.0009,
  ])
  if (order === 0) {
    piece(0x625554, 6, 1, (u, v) => [
      0.88 + 0.25 * u,
      0.55 + 0.048 * Math.sin(Math.PI * u) + v * 0.012,
      0.0012,
    ])
  }
  if (bare) {
    piece(metal, 8, 1, (u, v) => [
      0.34 + 0.28 * u,
      cuff(0.34 + 0.28 * u) - 0.012 + 0.013 * v,
      0.0024,
    ])
    return
  }

  const panel = order === 1 ? 0x555155 : order === 2 ? 0x4b4d40 : order === 10 ? 0x554c3c : 0x49404b
  // A short thumb-side gusset widens toward the index knuckle, over a
  // diagonal seam. Keep the crease across the inside of the palm free.
  piece(panel, 10, 7, (u, v) => {
    const sweep = 0.47 + side * (0.055 - 0.085 * v)
    return [
      sweep + (u - 0.5) * (0.34 - 0.12 * v),
      0.22 + v * (0.38 + 0.075 * Math.sin(Math.PI * u)),
      0.0013,
    ]
  })
  if (order === 2 || order === 10) {
    // Bound opening at the back of the scout's glove. The two pointed
    // corners narrow into the cuff and the knuckle bridge.
    const window = (u, v) => [
      0.47 + side * (0.065 - 0.08 * v) + (u - 0.5) * 0.205 * Math.sin(Math.PI * v) ** 0.68,
      0.27 + 0.266 * v,
    ]
    piece(0x746557, 4, 6, (u, v) => [...window(u, v), 0.0018])
    piece(skin, 4, 6, (u, v) => [...window(0.06 + 0.88 * u, 0.042 + 0.915 * v), 0.0021])
  } else {
    // The short raised seams fan towards three knuckles on the back.
    for (const offset of [-0.077, 0, 0.077]) {
      piece(order === 0 ? 0x665456 : 0x696361, 1, 5, (u, v) => [
        0.5 +
          offset * (0.57 + 0.49 * v) -
          side * 0.035 * v +
          (u - 0.5) * 0.016 * Math.sin(Math.PI * v),
        0.38 + 0.22 * v + 0.023 * Math.cos(offset * 24),
        0.0021,
      ])
    }
  }
  piece(metal, 6, 1, (u, v) => [
    0.48 + side * (0.105 * u - 0.03),
    0.28 + 0.09 * u + 0.014 * v,
    0.0024,
  ])
}
