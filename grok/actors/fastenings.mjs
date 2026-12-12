import { Color, MathUtils } from 'three'

const { clamp, lerp, smoothstep } = MathUtils
const circle = Math.PI * 2
const ink = 0x211b2b,
  bone = 0xede1cc,
  brass = 0xd8ad59,
  gold = 0xffdb94,
  silver = 0xe0ddea
const tint = (a, b, t) => new Color(a).lerp(new Color(b), t).getHex()

// A neckline is a single pattern. The cloth mask and both edges of the
// binding sample the same line in chest coordinates.
export function neckline(tile, x) {
  switch (tile) {
    case 2:
      return 0.431 + 0.87 * Math.abs(x - 0.021)
    case 3:
      return 0.417 + 3.85 * (x + 0.025) ** 2
    case 4:
      return 0.429 + 0.94 * Math.abs(x)
    case 7:
      return 0.468 + 0.52 * Math.abs(x + 0.023)
    case 8:
      return 0.408 + 0.62 * Math.abs(x + 0.011)
    case 10:
      return 0.418 + 0.91 * Math.abs(x)
    case 11:
      return 0.421 + 0.73 * Math.abs(x - 0.011)
  }
}
export function cutaway(tile, x, y, a) {
  const line = neckline(tile, x)
  if (line === undefined) return 0
  const side = tile === 3 || tile === 4 ? 0.496 : 0.537
  const limit = lerp(side, line, smoothstep(Math.cos(a), -0.45, 0.64))
  return smoothstep(y, limit - 0.015, limit + 0.015)
}

// Drape a fastening over the actual triangles. The front and back can
// project onto the same point, so use the outermost panel facing forward.
// A small index by height is built once per pattern, never per frame.
export function jacketSurface(geometry) {
  const p = geometry.attributes.position,
    points = geometry.index.array
  const slice = (y) => Math.floor(64 * y)
  const rows = []
  for (let i = 0; i < points.length; i += 3) {
    const a = points[i],
      b = points[i + 1],
      c = points[i + 2]
    const x = p.getX(a),
      y = p.getY(a),
      z = p.getZ(a)
    const dx = p.getX(b) - x,
      dy = p.getY(b) - y
    const ex = p.getX(c) - x,
      ey = p.getY(c) - y
    const det = dx * ey - dy * ex
    if (Math.abs(det) < 1e-10 || Math.max(z, p.getZ(b), p.getZ(c)) < 0) continue
    const triangle = { x, y, z, dx, dy, ex, ey, det, dz: p.getZ(b) - z, ez: p.getZ(c) - z }
    const first = slice(Math.min(y, p.getY(b), p.getY(c)))
    const end = slice(Math.max(y, p.getY(b), p.getY(c)))
    for (let n = first; n <= end; n++) (rows[n] ??= []).push(triangle)
  }
  return (x, y, rise = 0.005) => {
    let height = -Infinity
    for (const p of rows[slice(y)] ?? []) {
      const u = ((x - p.x) * p.ey - (y - p.y) * p.ex) / p.det
      if (u < -1e-6 || u > 1.000001) continue
      const v = (p.dx * (y - p.y) - p.dy * (x - p.x)) / p.det
      if (v < -1e-6 || u + v > 1.000001) continue
      height = Math.max(height, p.z + p.dz * u + p.ez * v)
    }
    if (!Number.isFinite(height)) throw new Error('Cloth anchor outside the shoulder at ' + [x, y])
    return [x, y, height + rise]
  }
}

export function dressForm(jacket, rings, fit) {
  const front = jacketSurface(jacket)
  // Follow the full circumference at a given height, including the back.
  // A fixed ellipse would cut straight through a high collar at the front.
  function wrap(a, y, rise) {
    const j = Math.max(
      1,
      rings.findIndex((p) => p.y <= y),
    )
    const r = rings[j - 1],
      next = rings[j]
    const t = clamp((r.y - y) / (r.y - next.y), 0, 1)
    const [x, h, z] = fit(r.clone().lerp(next, t), a, (j - 1 + t) / (rings.length - 1))
    return [x + Math.sin(a) * rise, h + 0.001, z + Math.cos(a) * rise]
  }
  return { front, wrap }
}

export function fastenings(w, chest, tile, neck, { front, wrap }) {
  const open = neckline(tile, 0) !== undefined
  function ribbon(c, path, width, rise = 0.007, steps = 18, cloth = false) {
    w.shell(
      chest,
      c,
      Math.max(1, Math.ceil(width / 0.009)),
      steps,
      (s, t) => {
        const [x, y] = path(t)
        const a = path(Math.max(0, t - 0.001)),
          b = path(Math.min(1, t + 0.001))
        const dx = b[0] - a[0],
          dy = b[1] - a[1]
        const d = ((s - 0.5) * width) / Math.max(0.00001, Math.hypot(dx, dy))
        return front(x - dy * d, y + dx * d, rise)
      },
      cloth,
    )
  }
  function enamel(x, y, rx, ry, c, metal = brass, sides = 8, rise = 0.012) {
    const at = (u, r, depth) =>
      front(x + rx * r * Math.sin(u * circle), y + ry * r * Math.cos(u * circle), rise + depth)
    w.shell(chest, metal, sides, 3, (u, t) =>
      at(u, [1, 1, 0.83, 0.73][Math.round(t * 3)], [0, 0.006, 0.008, 0.005][Math.round(t * 3)]),
    )
    w.shell(
      chest,
      (u, t) => tint(c, 0xfff5ea, 0.035 + 0.24 * t),
      sides,
      2,
      (u, t) => at(u, 0.78 * (1 - 0.98 * t), 0.006 + 0.009 * t),
    )
  }
  function piping(c, width, depth) {
    const [start, end] = {
      2: [-0.076, 0.088],
      3: [-0.14, 0.12],
      4: [-0.083, 0.083],
      7: [-0.086, 0.08],
      8: [-0.117, 0.107],
      10: [-0.085, 0.085],
      11: [-0.091, 0.11],
    }[tile]
    ribbon(
      c,
      (t) => {
        const x = lerp(start, end, t)
        return [x, neckline(tile, x)]
      },
      width,
      depth,
      30,
    )
  }
  if (open) {
    piping(tile === 4 ? 0x5698a6 : tile === 11 ? 0xa86673 : ink, 0.024, 0.0045)
    piping([2, 8, 10].includes(tile) ? brass : silver, 0.004, 0.006)
    // Return the free ends to the collar. The one-sided wrap has a
    // contrasting facing on the right, the other side stays bare.
    const ties = {
      2: [[0.088, 0.054, 0.023, ink, brass]],
      3: [
        [0.116, 0.04, 0.036, bone, 0x957870],
        [-0.136, -0.05, 0.018, ink, silver],
      ],
      4: [
        [-0.08, -0.041, 0.016, 0xc0f1ed, silver],
        [0.08, 0.041, 0.016, 0xc0f1ed, silver],
      ],
      8: [
        [-0.112, -0.055, 0.062, 0x502c70, brass],
        [0.104, 0.043, 0.045, 0x45215b, brass],
      ],
      10: [
        [-0.081, -0.056, 0.046, 0x344541, brass],
        [0.081, 0.056, 0.046, 0x344541, brass],
      ],
      11: [
        [-0.087, -0.061, 0.021, 0xab6278, bone],
        [0.108, 0.052, 0.028, 0xe0a4ad, bone],
      ],
    }
    for (const [end, x, wid, fabric, edge] of ties[tile] ?? []) {
      const start = neckline(tile, end) - 0.004
      const seam = (u, t, rise) => {
        const center = lerp(end, x * 0.74, t)
        const span = lerp(wid, Math.min(wid, 0.019), t)
        const y = lerp(start, neck - 0.014, t) - 0.041 * t * (1 - t)
        return front(center + (u - 0.5) * span, y, rise)
      }
      w.shell(chest, fabric, Math.ceil(wid / 0.008), 20, (u, t) => seam(u, t, 0.006), true)
      w.shell(chest, edge, 1, 20, (u, t) => seam(0.458 + u * 0.084, t, 0.008))
    }
  }
  function band(c, top, height, edge) {
    const at = (u, t, r = 0) => {
      const a = (u - 0.5) * circle
      const point = wrap(a, top - height * t, 0.0045 + r + 0.0016 * Math.sin(t * Math.PI))
      if (open) {
        const lift = 0.011 * (1 - t) ** 2
        point[0] += Math.sin(a) * lift
        point[1] += 0.011 * (1 - t)
        point[2] += Math.cos(a) * lift
      }
      return point
    }
    w.shell(
      chest,
      (u, t) => tint(c, ink, 0.25 * (1 - t)),
      32,
      8,
      (u, t) => at(u, t),
      true,
    )
    w.shell(chest, edge, 32, 1, (u, t) => at(u, 0.86 + 0.12 * t, 0.0012))
    w.shell(
      chest,
      c,
      32,
      1,
      (u, t) => {
        const [x, y, z] = at(u, 0)
        return [x * (1 - 0.37 * t), y - 0.003 * t, z * (1 - 0.37 * t)]
      },
      true,
    )
  }
  if (tile === 0) {
    band(0xefe3d4, neck + 0.024, 0.044, brass)
    for (const s of [-1, 1]) {
      w.shell(
        chest,
        (u, t) => tint(0x531627, 0xba3443, Math.sin(Math.PI * u) * (0.9 - 0.3 * t)),
        8,
        9,
        (u, t) => {
          const x = s * (0.006 + 0.047 * u + 0.015 * t)
          const y = neck - 0.008 - 0.037 * u - t * (0.052 + 0.067 * (1 - u))
          return front(x, y, 0.011 + 0.012 * Math.sin(Math.PI * u))
        },
        true,
      )
      ribbon(brass, (t) => [s * (0.006 + 0.015 * t), neck - 0.008 - 0.119 * t], 0.004, 0.017)
    }
    enamel(0, neck - 0.047, 0.024, 0.028, 0x592234, gold, 10, 0.025)
    enamel(0, neck - 0.047, 0.011, 0.019, 0xe34634, brass, 4, 0.038)
    ribbon(
      brass,
      (t) => [-0.055 - 0.087 * t, neck - 0.073 - 0.072 * Math.sin(t * 2.95) - 0.013 * t],
      0.004,
      0.012,
      25,
    )
    ribbon(
      gold,
      (t) => [-0.055 - 0.087 * t, neck - 0.073 - 0.053 * Math.sin(t * 2.95) - 0.013 * t],
      0.002,
      0.014,
      25,
    )
  } else if (tile === 1) {
    band(0x303447, neck + 0.023, 0.045, silver)
    const cross = (t) => [-0.108 + 0.237 * t, 0.541 - 0.212 * t]
    ribbon(ink, cross, 0.054, 0.005, 25, true)
    ribbon(0x544146, cross, 0.045, 0.009, 25, true)
    for (const s of [-1, 1])
      ribbon(
        0xa68a74,
        (t) => {
          const [x, y] = cross(t)
          return [x + s * 0.011, y + s * 0.011]
        },
        0.002,
        0.012,
      )
    enamel(-0.002, 0.444, 0.037, 0.036, 0x2b3344, silver, 6, 0.014)
    enamel(-0.002, 0.444, 0.018, 0.019, 0x3edce8, 0x68647b, 6, 0.028)
  } else if (tile === 2) {
    band(0x31303a, neck + 0.006, 0.018, brass)
    for (let i = 0; i < 3; i++) {
      const at = (u, t, offset = 0) => {
        const x = -0.045 - 0.092 * t + 0.02 * i * t
        const y = 0.488 + 0.02 * t - 0.04 * i * t + 0.046 * Math.sin(t * Math.PI) * (u - 0.5)
        return front(x, y, 0.009 + 0.006 * i + 0.006 * Math.sin(u * Math.PI) + offset)
      }
      w.shell(chest, i === 1 ? 0x506855 : 0x99ab58, 4, 10, (u, t) => at(u, t), true)
      w.shell(chest, gold, 1, 10, (u, t) => at(0.47 + 0.06 * u, t, 0.001))
    }
    enamel(-0.05, 0.483, 0.019, 0.021, 0x96da83, gold, 6, 0.03)
    ribbon(brass, (t) => [0.006 * t, 0.55 - 0.064 * t], 0.003)
    enamel(0.006, 0.48, 0.007, 0.014, 0xbbdd70, gold, 4)
  } else if (tile === 3) {
    band(0x281f35, neck + 0.012, 0.024, silver)
    enamel(0, 0.544, 0.01, 0.015, 0x9172bc, silver, 4, 0.013)
    for (const i of [0, 1]) {
      const path = (t) => [
        (t - 0.5) * (0.25 + 0.004 * i),
        0.456 - (0.018 + 0.019 * i) * Math.sin(Math.PI * t) + 0.03 * t ** 3,
      ]
      ribbon(silver, path, 0.0035, 0.007, 28)
      for (let j = 1; j < 8; j += 2)
        enamel(...path(j / 8), 0.0045, 0.0055, 0xc3a1ec, silver, 6, 0.008)
    }
    enamel(0, 0.426, 0.015, 0.026, 0x9957c2, silver, 6)
  } else if (tile === 4) {
    band(0x326f8d, neck + 0.012, 0.016, silver)
    for (const s of [-1, 1]) {
      for (const large of [0, 1]) {
        w.shell(chest, large ? 0x85e8ec : 0x347e9d, 4, 10, (u, t) =>
          front(
            s * t * (0.055 + 0.015 * large),
            0.48 + (-0.019 + 0.063 * large) * t + 0.033 * (u - 0.5) * Math.sin(Math.PI * t),
            0.009 + 0.009 * t + 0.003 * Math.sin(Math.PI * u),
          ),
        )
      }
    }
    enamel(0, 0.475, 0.01, 0.027, 0x58ddea, gold, 6, 0.021)
  } else if (tile === 5) {
    band(0x693e2c, neck + 0.018, 0.052, brass)
    enamel(0, 0.498, 0.036, 0.042, 0xba581c, brass, 8)
  } else if (tile === 6) {
    band(0xdad4cc, neck + 0.014, 0.048, 0x344894)
    enamel(0, 0.478, 0.036, 0.036, 0x3155a6, silver, 4)
  } else if (tile === 7 || tile === 12) {
    band(tile === 7 ? 0x7a1835 : 0x782835, neck + 0.018, 0.042, gold)
    for (let i = 0; i < 2; i++) {
      const fold = (u, t) =>
        front(
          (u - 0.5) * (0.244 - 0.018 * i),
          neck - 0.092 + 0.025 * Math.cos(5.6 * u + 0.44) - 0.039 * t + 0.022 * i,
          0.006 + 0.01 * i + 0.011 * Math.sin(Math.PI * t),
        )
      w.shell(chest, (u, t) => tint(0x601725, 0xc03245, 0.24 + 0.66 * t), 24, 5, fold, true)
      if (tile === 12) w.shell(chest, brass, 24, 1, (s, t) => fold(s, 0.94 + 0.06 * t))
    }
  } else if (tile === 8) {
    band(0x302541, neck + 0.006, 0.018, gold)
    ribbon(gold, (t) => [0.021 * Math.sin(t * 2.6), 0.55 - 0.1 * t], 0.0028)
    enamel(0.012, 0.446, 0.019, 0.026, 0x6b529c, brass, 5)
  } else if (tile === 9) {
    band(bone, neck + 0.019, 0.052, gold)
    enamel(0, 0.473, 0.022, 0.037, 0xaa6bc6, gold, 8)
  } else if (tile === 10) {
    band(0x264b47, neck + 0.015, 0.018, brass)
    ribbon(brass, (t) => [(t - 0.5) * 0.151, 0.497 - 0.033 * Math.sin(Math.PI * t)], 0.004)
    enamel(0, 0.458, 0.016, 0.033, 0x23ab8c, gold, 6)
  } else if (tile === 11) {
    band(0xb9757c, neck + 0.013, 0.013, bone)
    for (let k = 0; k < 5; k++) {
      const a = (circle * k) / 5
      enamel(
        0.065 + 0.017 * Math.cos(a),
        0.455 + 0.017 * Math.sin(a),
        0.009,
        0.01,
        0xfffaf5,
        0xefa9a6,
        6,
      )
    }
    enamel(0.065, 0.455, 0.008, 0.009, 0x94624e, gold, 5, 0.021)
  }
}
