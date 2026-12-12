import { fittedYoke } from './yokes.mjs'
import { collar } from './collars.mjs'
import { Color, MathUtils } from 'three'

const { clamp, lerp, smoothstep } = MathUtils
const circle = Math.PI * 2
const ink = 0x211b2b,
  bone = 0xede1cc,
  brass = 0xd8ad59,
  gold = 0xffdb94,
  silver = 0xe0ddea
const tint = (a, b, t) => new Color(a).lerp(new Color(b), t).getHex()

// Cut the main fabric on the piping line. Under a raised yoke the
// opening extends past that seam so the print ends inside the fold.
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
  const forward = Math.cos(a)
  if (tile === 2 && x > 0 && forward < 0.15)
    return Math.max(
      smoothstep(y, 0.512, 0.534),
      smoothstep(x, 0.025, 0.07) * smoothstep(y, 0.426, 0.451),
    )
  if (tile === 4) {
    const edge = lerp(
      0.458,
      Math.max(0.441, 0.415 + 0.42 * Math.abs(x)),
      smoothstep(forward, -0.78, 0.34),
    )
    return smoothstep(y, edge - 0.01, edge + 0.01)
  }
  if (tile === 10) {
    const v = 0.42 + 0.82 * Math.abs(x - 0.012)
    const side = smoothstep(Math.abs(x - 0.011), 0.019, 0.036)
    const edge = lerp(0.545, lerp(v, 0.545, side), smoothstep(forward, 0.44, 0.89))
    // Keep the lapel's blended edge below the first bare neck ring.
    const blend = lerp(0.008, 0.005, smoothstep(edge, 0.5, 0.545))
    return smoothstep(y, edge - blend, edge + blend)
  }
  const side = tile === 3 ? 0.496 : 0.537
  const limit = lerp(side, line, smoothstep(forward, -0.45, 0.64))
  return smoothstep(y, limit - 0.015, limit + 0.015)
}

// Drape a fastening over the actual triangles. The front and back can
// project onto the same point, so use the outermost panel facing forward.
// A small index by height is built once per pattern, never per frame.
export function jacketSurface(geometry, outerLayers = []) {
  const slice = (y) => Math.floor(64 * y)
  const rows = []
  for (const layer of [geometry, ...outerLayers]) {
    const p = layer.attributes.position
    const points = layer.index?.array
    const count = points?.length ?? p.count
    for (let i = 0; i < count; i += 3) {
      const a = points ? points[i] : i,
        b = points ? points[i + 1] : i + 1,
        c = points ? points[i + 2] : i + 2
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
  return { front, wrap, jacket }
}

export function fastenings(w, chest, tile, neck, { front, wrap, jacket }) {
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
  function enamel(x, y, rx, ry, c, metal = brass, sides = 8, rise = 0.012, faceted = false) {
    const at = (u, r, depth) =>
      front(x + rx * r * Math.sin(u * circle), y + ry * r * Math.cos(u * circle), rise + depth)
    w.shell(chest, metal, sides, 3, (u, t) =>
      at(u, [1, 1, 0.83, 0.73][Math.round(t * 3)], [0, 0.006, 0.008, 0.005][Math.round(t * 3)]),
    )
    w.shell(
      chest,
      (u, t) => {
        const gleam = faceted ? 0.4 * Math.max(0, Math.cos(circle * u - 0.6)) * (1 - t) : 0
        return tint(c, 0xfff5ea, 0.035 + 0.24 * t + gleam)
      },
      sides,
      2,
      (u, t) => at(u, 0.78 * (1 - 0.98 * t), 0.006 + 0.009 * t),
    )
  }
  // Hammered metal around a bent, tapered enamel insert. Its perimeter
  // seats on the outer fold, and the center catches a narrow glint.
  function leaf([x, y], [tx, ty], depth, bow, dye, edge) {
    const length = Math.hypot(tx - x, ty - y)
    const nx = (y - ty) / length
    const ny = (tx - x) / length
    const shape = (u, t, glass) => {
      const v = glass ? 0.084 + 0.83 * u : u
      const bend = Math.sin(Math.PI * v)
      const width = (0.96 - 0.28 * v) * bend
      const q = bow * bend + (2 * t - 1) * (glass ? 0.69 : 1) * depth * width
      const ridge = (1 - Math.abs(2 * t - 1)) * width
      return front(
        lerp(x, tx, v) + nx * q,
        lerp(y, ty, v) + ny * q,
        0.002 + 0.0025 * ridge + (glass ? 0.002 : 0),
      )
    }
    w.shell(chest, edge, 10, 2, (u, t) => shape(u, t, false))
    w.shell(
      chest,
      (u, t) => tint(dye, edge, 0.18 + 0.45 * u * (1 - t)),
      8,
      2,
      (u, t) => shape(u, t, true),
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
  const hasYoke = [2, 3, 4, 10].includes(tile)
  const strapTop = collar(w, chest, tile, neck, wrap, front, hasYoke)
  const yoke = hasYoke ? fittedYoke(w, chest, tile, wrap) : []
  if (open && tile !== 4) {
    piping(tile === 11 ? 0xa86673 : ink, 0.024, 0.0045)
    piping([2, 8, 10].includes(tile) ? brass : silver, 0.004, 0.006)
  }
  if (open && !hasYoke) {
    // Return the free ends to the collar. The one-sided wrap has a
    // contrasting facing on the right, the other side stays bare.
    const ties = {
      8: [
        [-0.112, -0.055, 0.062, 0x502c70, brass],
        [0.104, 0.043, 0.045, 0x45215b, brass],
      ],
      11: [
        [-0.087, -0.061, 0.021, 0xab6278, bone],
        [0.108, 0.052, 0.028, 0xe0a4ad, bone],
      ],
    }
    for (const [end, x, wid, fabric, edge] of ties[tile] ?? []) {
      const start = neckline(tile, end) - 0.004
      const endWidth = Math.min(wid, 0.019)
      const left = strapTop(x * 0.655 - endWidth * 0.5),
        right = strapTop(x * 0.655 + endWidth * 0.5)
      const seam = (u, t, rise) => {
        const center = lerp(end, x * 0.655, t)
        const span = lerp(wid, endWidth, smoothstep(t, 0, 0.87))
        const y = lerp(start, lerp(left, right, u), t) - 0.056 * t * (1 - t)
        return front(center + (u - 0.5) * span, y, rise * (1 - 0.76 * smoothstep(t, 0.74, 1)))
      }
      w.shell(chest, fabric, Math.ceil(wid / 0.008), 20, (u, t) => seam(u, t, 0.006), true)
      w.shell(chest, edge, 1, 20, (u, t) => seam(0.458 + u * 0.084, t, 0.008))
    }
  }
  if (tile === 0) {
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
    // Fasten the open end of the V beneath the field cape.
    const tie = (t) => [0.085 - 0.044 * t, 0.487 + 0.043 * t - 0.008 * Math.sin(Math.PI * t)]
    ribbon(ink, tie, 0.023, 0.007, 14, true)
    ribbon(gold, tie, 0.003, 0.008, 14)
    enamel(0.086, 0.487, 0.014, 0.019, 0x284335, brass, 4, 0.008, true)
    enamel(-0.044, 0.483, 0.018, 0.023, 0x8b9e60, brass, 8, 0.02)
  } else if (tile === 3) {
    front = jacketSurface(jacket, yoke)
    // Echo the crescent on the skirt with a pearl and a cut amethyst.
    const moon = (u, t) => {
      const a = (0.31 + 1.38 * u) * Math.PI
      const beam = 0.019 - 0.0085 * t * Math.sin(Math.PI * u)
      return front(
        -0.004 + Math.cos(a) * beam,
        0.498 + Math.sin(a) * beam,
        0.004 + 0.003 * Math.sin(t * Math.PI),
      )
    }
    ribbon(silver, (t) => [-0.004, 0.53 - 0.014 * t], 0.003, 0.005, 8)
    enamel(-0.004, 0.519, 0.005, 0.006, 0xe1cef4, 0xb4a0ca, 6, 0.005, true)
    w.shell(
      chest,
      (u, t) => tint(0x8a709f, 0xfffae6, 0.16 + 0.54 * Math.sin(t * Math.PI) + 0.22 * u),
      22,
      3,
      moon,
    )
    enamel(0.006, 0.5, 0.007, 0.014, 0x7443b1, 0xe5cdf5, 4, 0.003, true)
    const chain = (t) => [-0.076 + 0.13 * t, 0.475 + 0.006 * t - 0.031 * Math.sin(Math.PI * t)]
    ribbon(0xab9cb7, chain, 0.0048, 0.004)
    enamel(0.054, 0.481, 0.021, 0.029, 0x8944b6, 0xe0cfe0, 6, 0.001, true)
  } else if (tile === 4) {
    front = jacketSurface(jacket, yoke)
    // Pair swept upper wings with two shorter, darker tips.
    for (const side of [-1, 1]) {
      leaf(
        [0.026 + side * 0.009, 0.451],
        [0.026 + side * 0.069, 0.464 + side * 0.012],
        0.011,
        -side * 0.016,
        0x258791,
        silver,
      )
      leaf(
        [0.026 + side * 0.004, 0.438],
        [0.026 + side * 0.048, 0.394 + side * 0.013],
        0.009,
        -side * 0.011,
        0x32455b,
        0xaadfdd,
      )
    }
    enamel(0.026, 0.45, 0.022, 0.03, 0x20c7c8, silver, 5, 0.001, true)
  } else if (tile === 5) {
    enamel(0, 0.498, 0.036, 0.042, 0xba581c, brass, 8)
  } else if (tile === 6) {
    enamel(0, 0.478, 0.036, 0.036, 0x3155a6, silver, 4)
  } else if (tile === 7 || tile === 12) {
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
    ribbon(gold, (t) => [0.021 * Math.sin(t * 2.6), 0.55 - 0.1 * t], 0.0028)
    enamel(0.012, 0.446, 0.019, 0.026, 0x6b529c, brass, 5)
  } else if (tile === 9) {
    enamel(0, 0.473, 0.022, 0.037, 0xaa6bc6, gold, 8)
  } else if (tile === 10) {
    // Tuck the cord and the gilt ribbon under the collar.
    const left = (t) => [-0.012 - 0.01 * Math.sin(t * Math.PI), 0.439 + 0.104 * t]
    ribbon(ink, left, 0.024, 0.005, 19, true)
    ribbon(brass, left, 0.003, 0.007, 19)
    const crest = (t) => [0.011 - 0.003 * Math.sin(Math.PI * t), 0.54 - 0.08 * t]
    ribbon(0xc6ae65, crest, 0.004, 0.004, 17)
    enamel(0.011, 0.453, 0.009, 0.017, 0x186756, brass, 6, 0.007, true)
    enamel(-0.067, 0.434, 0.014, 0.018, 0x468678, brass, 6, 0.018)
  } else if (tile === 11) {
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
