// All pattern coordinates are on the train, from left to right and collar to hem.
// The surface and the appliqués share a pin line and the existing mantle spring.
import { Color, MathUtils } from 'three'
const { lerp, smoothstep } = MathUtils
const pi = Math.PI
const colors = [
  [0x492c3c, 0x943f47, 0xc4a179],
  [0x332e38, 0x63554e, 0xc69a63],
  [0x364538, 0x84906a, 0xd0bd86],
  [0x493956, 0xa38ba7, 0xe1cfba],
]

// Each entry is the extension of the cut at the free edge, in mantle units.
const hems = [
  (u, x) => 0.065 * Math.sin(2 * pi * u) ** 2 - 0.035 * Math.exp(-85 * x * x),
  (_u, x) => 0.042 * (1 - x ** 4) - 0.024 * x,
  (u) => 0.108 * (1 - u) ** 1.4 - 0.033 * u,
  (u, x) => 0.155 * Math.sin(2 * pi * u) ** 2 - 0.018 * Math.cos(pi * x),
]

export function cutRoadHem(tile, u, t) {
  return hems[tile](u, 2 * u - 1) * smoothstep(t, 0.25, 1)
}

export function dressRoadMantle(w, mantle, tile, point) {
  const [shadow, cloth, metal] = colors[tile]
  const tint = new Color(shadow),
    light = new Color(cloth),
    dyed = new Color()
  function band(color, cut, top, bottom, lift, columns = 20, rows = 1) {
    w.flexShell(
      mantle,
      color,
      columns,
      rows,
      (s, v) => {
        const u = cut(s)
        const [x, y, z] = point(u, lerp(top(s), bottom(s), v))
        return [x, y, z - lift(s, v)]
      },
      true,
    )
  }
  const span = (a, b) => (s) => lerp(a, b, s)
  const constant = (n) => () => n
  // Each storm flap is turned under at its lower edge. Its lit lip and
  // recessed underside meet at the same fold, including at full stride.
  function flap(left, right, top, bottom, depth) {
    const width = span(left, right)
    const lift = (s, v) =>
      0.005 +
      depth * Math.sin(pi * s) * (0.29 + 0.71 * v) +
      0.004 * Math.sin(pi * s) ** 2 * Math.sin(pi * v) * Math.cos(13 * s - 2 * v)
    band(
      (s, v) =>
        dyed
          .lerpColors(
            tint,
            light,
            0.2 + 0.51 * (1 - v) + 0.13 * Math.sin(pi * s) + 0.1 * Math.cos(13 * s - 2 * v),
          )
          .getHex(),
      width,
      top,
      bottom,
      lift,
      20,
      5,
    )
    band(
      tile === 1 ? 0x886d57 : metal,
      width,
      (s) => bottom(s) - 0.013,
      bottom,
      (s) => lift(s, 1) + 0.0022,
    )
    band(
      shadow,
      width,
      bottom,
      (s) => bottom(s) + 0.014,
      (s, v) => lerp(lift(s, 1), 0.002, v),
    )
    return (s, v, rise) => {
      const [x, y, z] = point(width(s), lerp(top(s), bottom(s), v))
      return [x, y, z - lift(s, v) - rise]
    }
  }
  // Sewn narrow binding. Integrating its path in pattern space keeps it
  // attached along a curved edge instead of spanning a fold in midair.
  function binding(left, right, line, thickness, color, depth = 0.005) {
    band(color, span(left, right), line, (s) => line(s) + thickness, constant(depth), 20, 1)
  }
  if (tile === 0) {
    // A captain's layered cavalry cape. The opposing points leave the
    // embroidered crest open, and frame the shoulders below the nape.
    for (const side of [0, 1]) {
      const reverse = (s) => (side ? 1 - s : s)
      const shoulder = flap(
        side ? 0.52 : 0.015,
        side ? 0.985 : 0.48,
        (s) => 0.045 + 0.11 * reverse(s),
        (s) => 0.19 + 0.25 * (1 - reverse(s)) ** 1.4,
        0.013,
      )
      // Folded bullion braid tapers towards the shoulder seam.
      for (let k = 0; k < 2; k++)
        stroke(
          w,
          mantle,
          shoulder,
          k ? 0xb18d69 : 0x633342,
          (t) => [
            side ? 0.12 + 0.72 * t : 0.88 - 0.72 * t,
            0.25 + 0.22 * k + 0.21 * Math.sin(pi * t),
          ],
          0.043,
          0.0026,
        )
      binding(
        side ? 0.54 : 0.025,
        side ? 0.975 : 0.46,
        (s) => 0.84 + 0.065 * Math.sin(pi * s),
        0.026,
        shadow,
      )
    }
  } else if (tile === 1) {
    // Work leather across the shoulders. An inset bellows pocket sits
    // below the harness where the smith can reach it over his left hip.
    const yoke = flap(
      0.025,
      0.975,
      (s) => 0.05 + 0.075 * Math.sin(pi * s),
      (s) => 0.28 + 0.11 * s + 0.055 * Math.sin(pi * s),
      0.014,
    )
    // Two webbing channels bridge the yoke to the gusseted tool roll.
    for (const u of [0.16, 0.39])
      band(0x6e5345, span(u, u + 0.047), constant(0.31), constant(0.89), constant(0.004), 3, 10)
    const gusset = flap(
      0.084,
      0.529,
      (s) => 0.64 + 0.046 * s,
      (s) => 0.87 + 0.052 * Math.sin(pi * s),
      0.013,
    )
    stroke(
      w,
      mantle,
      gusset,
      0x786457,
      (t) => [0.09 + 0.82 * t, 0.72 + 0.085 * Math.sin(pi * t)],
      0.029,
    )
    stroke(
      w,
      mantle,
      yoke,
      0x8a7766,
      (t) => [0.05 + 0.9 * t, 0.61 + 0.085 * Math.sin(pi * t)],
      0.026,
    )
    flap(
      0.09,
      0.52,
      (s) => 0.58 + 0.046 * s,
      (s) => 0.76 + 0.065 * Math.sin(pi * s),
      0.019,
    )
    // One off-centre tongue bridges the flap seam. A narrow brass
    // roller encloses it; the lower end remains leather.
    band(0x483736, span(0.181, 0.25), constant(0.625), constant(0.84), constant(0.028), 3, 5)
    binding(0.168, 0.263, constant(0.73), 0.029, metal, 0.0295)
  } else if (tile === 2) {
    // Leaf-shaped bias flap sheds rain across the left shoulder. The
    // shorter, high side reveals the undercape and its parallel stitch.
    const hood = flap(
      0.018,
      0.976,
      (s) => 0.06 + 0.08 * s,
      (s) => 0.21 + 0.55 * (1 - s) ** 1.65 + 0.09 * Math.sin(pi * s),
      0.017,
    )
    // Three tapered veins grow out of one spine. Leave the opposing
    // half of the storm hood plain so the motif reads in the field.
    stroke(
      w,
      mantle,
      hood,
      0xc0bc91,
      (t) => [0.18 + 0.55 * t, 0.84 - 0.68 * t + 0.1 * Math.sin(pi * t)],
      0.024,
    )
    for (let i = 0; i < 3; i++) {
      const start = 0.15 + i * 0.2
      stroke(
        w,
        mantle,
        hood,
        0xabb089,
        (t) => [
          0.18 + 0.55 * start + 0.05 * t,
          0.84 - 0.68 * start + 0.1 * Math.sin(pi * start) - 0.24 * t,
        ],
        0.047,
      )
    }
    binding(
      0.045,
      0.94,
      (s) => 0.29 + 0.55 * (1 - s) ** 1.65 + 0.09 * Math.sin(pi * s),
      0.018,
      metal,
    )
  } else {
    // Split petal falls open around the hair, each with a pale turned
    // facing and a fine inner vein running out toward the lower corner.
    for (const side of [0, 1]) {
      const rev = (s) => (side ? 1 - s : s)
      const petal = flap(
        side ? 0.59 : 0.015,
        side ? 0.985 : 0.41,
        (s) => 0.19 + 0.29 * rev(s),
        (s) => 0.6 + 0.3 * Math.sin(pi * rev(s)) + 0.04 * rev(s),
        0.014,
      )
      // A sweep of lunar silk remains visible below the long tresses.
      for (let i = 0; i < 2; i++)
        stroke(
          w,
          mantle,
          petal,
          i ? 0xc8a8bd : 0x70566e,
          (t) => [
            rev(0.19 + 0.52 * t + 0.11 * i * Math.sin(pi * t)),
            0.3 + 0.57 * t - 0.06 * Math.sin(2 * pi * t),
          ],
          i ? 0.026 : 0.069,
          0.002 + i * 0.0012,
        )
      if (side) {
        // A pearl crescent on the outer fall is visible below the hair.
        stroke(
          w,
          mantle,
          petal,
          0xddcabb,
          (t) => {
            const a = 0.31 * pi + 1.53 * pi * t
            return [0.51 + 0.19 * Math.cos(a), 0.7 + 0.145 * Math.sin(a)]
          },
          0.051,
          0.005,
        )
      }
      binding(
        side ? 0.66 : 0.06,
        side ? 0.94 : 0.34,
        (s) => 0.88 + 0.048 * Math.sin(pi * s),
        0.021,
        metal,
      )
    }
  }
}

// A flat, pressure-tapered inlay laid in the local warp and weft. Offset
// across the path normal so even a vertical line retains a physical width.
function stroke(w, joint, sample, color, path, width, rise = 0.0025) {
  w.flexShell(
    joint,
    color,
    2,
    16,
    (s, t) => {
      const [u, v] = path(t),
        a = path(Math.max(0, t - 0.005)),
        b = path(Math.min(1, t + 0.005))
      const dx = b[0] - a[0],
        dy = b[1] - a[1]
      const d = ((s - 0.5) * width * (0.12 + 0.88 * Math.sin(pi * t) ** 0.68)) / Math.hypot(dx, dy)
      return sample(u - dy * d, v + dx * d, rise)
    },
    true,
  )
}

// Curved reverse facings over the plain rear quarters of the captain's
// skirts. They use the skirt joint rather than following the shoulder cape.
export function captainTurnback(w, chest, panel, long) {
  const face = (s, t, offset = 0) => {
    const inner = 0.94 - 0.17 * t - 0.2 * t * t
    const u = lerp(inner, 0.986, s)
    return panel(u, lerp(0.19, 0.975, t), 0.004 + 0.007 * Math.sin(pi * s) * t + offset)
  }
  w.flexShell(chest, long ? 0x543042 : 0x432c38, 8, 14, face, true)
  w.flexShell(chest, long ? 0xc4a179 : 0x9f785e, 1, 14, (s, t) => face(s * 0.052, t, 0.0018), true)
  if (long) {
    // An acanthus turn at the trailing corner follows the open vent.
    const stem = (t) => [0.25 + 0.42 * t + 0.09 * Math.sin(pi * t), 0.91 - 0.4 * t]
    stroke(w, chest, face, 0xb68e69, stem, 0.042)
    for (let i = 0; i < 3; i++) {
      const [u, v] = stem(0.13 + i * 0.21)
      stroke(w, chest, face, 0x98655a, (t) => [u + 0.21 * Math.sin(1.9 * t), v - 0.057 * t], 0.051)
    }
  }
  w.flexShell(chest, 0xa45850, 8, 2, (s, t) => face(s, 0.877 + 0.035 * t + 0.052 * s, 0.002), true)
}
