import * as T from 'three'
import { bareSleeve, bracer } from './armwear.mjs'
import { cutaway, dressForm, fastenings, neckline } from './fastenings.mjs'
import { cutRoadHem, dressRoadMantle } from './road-mantles.mjs'
import { stitch } from './brocade.mjs'
import { fitSash } from './sashes.mjs'
import { patch, surface, weave } from './cloth.mjs'
export { loadVestments } from './cloth.mjs'

const swatch = ({ order, scout, artist }) => (order < 0 ? (artist ? 3 : scout ? 2 : 0) : order)
const fitting = (tile) => ([1, 3, 4, 6, 8, 11].includes(tile) ? 0xbdbac3 : 0xc8ab83)
const tau = 2 * Math.PI
const { lerp, smoothstep, clamp } = T.MathUtils

// Shoulder, rib cage, waist and hip sections. The cut follows the
// chest joint so fittings cannot slide relative to their painted seams.
export function tailor(w, chest, mantle, style) {
  const { slim, accent, ink, skin } = style
  const gold = fitting(swatch(style))
  const tile = swatch(style)
  const armor = [1, 5, 6].includes(tile)
  const high = armor || tile === 0 || tile === 12
  const open = neckline(tile, 0) !== undefined
  const neck = slim ? 0.561 : 0.592
  const profile = new T.CatmullRomCurve3(
    [
      [0.057, neck + 0.022, 0.058],
      [0.06, neck + 0.004, 0.06],
      [0.082, neck - 0.017, 0.068],
      [0.142, 0.528, 0.089],
      [0.174, 0.502, 0.108],
      [0.164, 0.465, 0.128],
      [0.165, 0.403, 0.141],
      [0.158, 0.356, 0.132],
      [0.142, 0.288, 0.111],
      [0.132, 0.211, 0.098],
      [0.143, 0.145, 0.104],
      [0.164, 0.075, 0.115],
      [0.164, 0.054, 0.112],
      [0.142, 0.024, 0.089],
    ].map(
      ([x, y, z], i) =>
        new T.Vector3(
          x * (i < 3 ? (open && i < 2 ? 0.82 : 1) : slim ? 1 : 1.154),
          !slim && i >= 3 ? y * 1.058 : y,
          z * (slim ? (open && i < 2 ? 0.82 : 1) : 1.114),
        ),
    ),
  )
  const rows = 39
  const rings = Array.from({ length: rows + 1 }, (_, j) => profile.getPoint(j / rows))
  const scale = slim ? 1 : 1.154
  const shirt = weave('front', tile, tile === 2 ? 0x292633 : ink, skin)
  // Project onto a fixed cloth width. Angular coordinates alone would
  // pinch the zipper and the clasp into the narrowing collar.
  function fit(r, a, v) {
    const c = Math.cos(a),
      s = Math.sin(a)
    const face = smoothstep(c, -0.035, 0.34)
    const top = smoothstep(r.y, 0.37, 0.52)
    const chestEase = slim ? 0.014 : 0.003
    const pleat = (armor ? 0.0015 : 0.004) * Math.sin(8 * a + 6 * v) * Math.sin(3.12 * v) ** 2
    const roll =
      (slim ? 0.017 : 0.009) * Math.sin(1.6 * a) ** 2 * smoothstep(r.y, 0.25, 0.39) * (1 - top)
    const lift = chestEase * face * Math.exp(-(((r.y - 0.417) / 0.067) ** 2))
    const x = (r.x + pleat) * s
    const y = r.y - 0.01 * s * s * top - 0.008 * c * smoothstep(r.y, neck - 0.029, neck + 0.01)
    const z = (r.z + pleat + roll) * c + lift
    const t = (neck - y) / (neck - 0.067)
    const u = 0.5 + (0.4 * x) / (0.163 * scale) + 0.056 * a
    const armhole = tile === 2 ? x : tile === 3 ? Math.abs(x) : 0
    const bare =
      smoothstep(armhole, tile === 2 ? 0.074 : 0.108, tile === 2 ? 0.105 : 0.134) *
      smoothstep(y + 0.35 * armhole, 0.45, 0.49)
    const inset = Math.hypot((u - 0.5) / 0.082, (t - (tile === 1 ? 0.218 : 0.164)) / 0.095)
    const printedGem = tile === 3 || tile === 4 || tile === 10
    const jewel = printedGem ? Math.hypot((u - 0.5) / 0.066, (t - 0.33) / 0.137) : Infinity
    const print = smoothstep(Math.min(inset, jewel), 0.95, 1.22)
    const coverage = face * smoothstep(t, -0.014, 0.051) * print
    return [x, y, z, u, t, coverage, Math.max(bare, cutaway(tile, x, y, a))]
  }
  const facings = tile === 0 ? [marshalLapel(w, chest, rings, fit, neck)] : []
  // Carry exposed skin through the same rings all the way under the head.
  // Two independent radial grids made a sawtooth at the old collar seam.
  const rise = open ? 2 : 0
  const jacket = surface(
    chest,
    'jacket',
    shirt,
    48,
    rows + rise,
    (u, v) => {
      const j = Math.round(v * (rows + rise)) - rise
      const a = tau * (u - 0.5)
      if (j < 0) {
        const [y, width, depth, center] =
          j === -2 ? [0.704, 0.055, 0.064, 0.013] : [0.609, 0.0395, 0.046, 0.006]
        return [width * Math.sin(a), y, center + depth * Math.cos(a), 0.5, 0, 0, 1]
      }
      return fit(rings[j], a, j / rows)
    },
    facings,
  )
  // Closed collars conceal the base of the neck.
  if (!open) {
    const throat = [
      [0.497, 0.084, 0.063, 0],
      [0.558, 0.048, 0.048, 0],
      [0.615, 0.044, 0.048, 0.004],
      [0.704, 0.055, 0.064, 0.013],
    ]
    w.shell(
      chest,
      (_u, v) =>
        new T.Color(skin)
          .multiply(new T.Color(1, 0.92 - 0.27 * v, 0.9 - 0.18 * v))
          .multiplyScalar(1.01 - 0.36 * v)
          .getHex(),
      16,
      throat.length - 1,
      (u, v) => {
        const [y, x, z, d] = throat[Math.round(v * (throat.length - 1))]
        return [x * Math.sin(u * tau), y, z * Math.cos(u * tau) + d]
      },
      'skin',
    )
    w.shell(
      chest,
      0x282431,
      32,
      2,
      (u, t) => {
        const [x, y, z] = fit(rings[0], tau * (u - 0.5), 0)
        return [x * (1 - 0.42 * t), y - 0.004 * t, z * (1 - 0.42 * t)]
      },
      true,
    )
    w.shell(
      chest,
      tile < 4 ? 0x55474a : gold,
      32,
      1,
      (s, t) => {
        const a = tau * s
        return [
          0.058 * Math.sin(a),
          neck + 0.022 - 0.002 * t - 0.01 * Math.sin(a) ** 2 - 0.008 * Math.cos(a),
          (slim ? 0.059 : 0.066) * Math.cos(a),
        ]
      },
      tile < 4,
    )
  }
  // Raise the back edge of the formal collar. A short neckline sits flush
  // against the clavicle so it cannot project through the face in profile.
  if (high) {
    for (const side of [-1, 1]) {
      const open = tile === 1 ? 0.73 : 0.98
      const up = tile === 1 ? 0.071 : tile === 0 ? 0.036 : 0.049
      const collar = (s, t, extra = 0) => {
        const a = side * lerp(open + 0.24 * t, Math.PI, s)
        const radius = 0.07 + t * 0.002 + extra
        return [
          Math.sin(a) * radius,
          neck - 0.024 + up * t * (0.61 + 0.58 * Math.sin(2.25 * s)) + 0.007 * s,
          Math.cos(a) * (radius + 0.013) - 0.011,
        ]
      }
      w.shell(
        chest,
        (s, t) => new T.Color(accent).lerp(new T.Color(ink), 0.27 + 0.52 * (1 - t)).getHex(),
        18,
        5,
        (s, t) => collar(s, t),
        true,
      )
      w.shell(chest, gold, 18, 1, (s, t) => collar(s, 0.931 + 0.067 * t, 0.0014))
      w.shell(chest, gold, 1, 5, (s, t) => collar(s * 0.019, t, 0.0017))
    }
  }
  fastenings(w, chest, tile, neck, dressForm(jacket, rings, fit))
  train(w, mantle, style, tile)
}

// Locate the ivory facing on the cut itself. Intersect the two neighbouring
// chest rings at the desired print column, then interpolate down the seam.
// The trim, lapel and stud all use this once, when building the shared rig.
function marshalLapel(w, chest, rings, fit, neck) {
  function column(index, u) {
    let lo = 0,
      hi = 1.44
    const sample = (angle) => fit(rings[index], angle, index / (rings.length - 1))
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5
      if (sample(mid)[3] < u) lo = mid
      else hi = mid
    }
    return sample((lo + hi) * 0.5)
  }
  function onShirt(u, v, rise) {
    const y = neck - v * (neck - 0.067)
    const end = rings.findIndex((r) => r.y < y)
    let a = column(end - 1, u),
      b = column(end, u)
    if (a[4] > v) {
      b = a
      a = column(end - 2, u)
    }
    const t = clamp((v - a[4]) / (b[4] - a[4]), 0, 1)
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) + rise, u, v, 1]
  }
  // The free edge bows up, the lining turns back under the facing.
  function fold(s, t, offset = 0) {
    const inner = 0.527 + 0.151 * (1 - t) ** 1.45
    const corner = 0.283
    const outer =
      t < corner ? lerp(0.688, 0.951, t / corner) : lerp(0.951, 0.535, (t - corner) / (1 - corner))
    const loft = Math.sin(Math.PI * t) ** 0.75
    return onShirt(
      lerp(inner, outer, s),
      0.046 + 0.787 * t,
      0.0025 + loft * (0.006 + 0.023 * s - 0.006 * s ** 6) + offset,
    )
  }
  w.shell(
    chest,
    0x592f37,
    1,
    32,
    (s, t) => {
      const [x, y, z] = fold(1, t, -(0.006 + 0.027 * Math.sin(Math.PI * t)) * s)
      return [x + 0.002 * s, y, z]
    },
    true,
  )
  w.shell(chest, 0xb5896c, 1, 32, (s, t) => fold(0.973 + 0.027 * s, t, 0.0012).slice(0, 3))
  const [x, y, z] = fold(0.694, 0.279)
  w.gem(chest, 0xb28755, [x, y, z + 0.001], [0.013, 0.014, 0.005], [0, 0.51, 0])
  w.gem(chest, 0x5f3d3e, [x + 0.002, y, z + 0.005], [0.006, 0.006, 0.003], [0, 0.51, 0])
  return patch(10, 32, fold)
}

// Deep scallops and unequal tails keep the silhouette recognizable from
// the travel camera. The top ring is pinned, the free hem uses the spring rig.
function train(w, mantle, { artist, scout, accent, order }, tile) {
  const compact = tile < 4
  const roadCut = compact && order >= 0
  const gold = fitting(tile)
  const side = tile % 2 ? 1 : -1
  const length = [0.546, 0.46, 0.404, 0.566, 0.97, 1.03, 0.94, 0.83, 1.21, 1.1, 0.77, 0.93, 1.15][
    tile
  ]
  const width = [
    0.208, 0.229, 0.186, 0.185, 0.3, 0.285, 0.26, 0.222, 0.28, 0.26, 0.22, 0.315, 0.276,
  ][tile]
  const point = (u, t) => {
    const across = 2 * u - 1
    const v = Math.abs(across)
    const wave = Math.sin(t * 2.25)
    const flare = 0.125 + (width - 0.125) * Math.sin(t * 1.92) ** 0.73
    const arc = compact
      ? 0.018 * v + (tile === 2 ? 0.056 * across : 0)
      : artist
        ? 0.072 * across * across
        : scout
          ? 0.14 * (1 - v)
          : -0.064 * v * v
    const split = artist && !compact ? 0.17 * Math.max(0, 1 - v * 4) : 0
    const fall =
      length -
      arc -
      split +
      side * across * (compact ? 0.009 : scout ? 0.117 : 0.062) +
      (compact ? 0.007 : 0.027) * Math.cos(12 * u)
    const pleat =
      (compact ? 0.009 : 0.015 + 0.017 * t) * Math.sin(u * 25.1 + 0.6 * t) * Math.sqrt(t)
    const x = across * flare + side * (compact ? 0.006 * wave : 0.045 * wave + 0.035 * t * t)
    const y = 0.054 - fall * t - 0.03 * v * v - (roadCut ? cutRoadHem(tile, u, t) : 0)
    // Keep the crest clear of the moving shoulder blades, leaving the
    // collar seam, outer edges and the free hem at their original depth.
    const ease =
      0.016 *
      smoothstep(t, 0, 0.13) *
      (1 - smoothstep(t, 0.34, 0.68)) *
      (1 - smoothstep(v, 0.27, 0.8))
    const z = compact
      ? -0.024 - ease - 0.057 * Math.sin(t * 2.48) - 0.03 * t + 0.05 * v * v + pleat
      : -0.041 - 0.169 * wave - 0.026 * t - 0.045 * Math.sin(t * 5.1) + 0.025 * v * v + pleat
    const paintT = compact ? t : t < 0.53 ? t * 1.51 : 0.8 + (t - 0.53) * 0.42
    return [x, y, z, 1 - u, paintT, 1]
  }
  surface(mantle, 'train', weave('back', tile, accent), 36, 24, point)
  if (roadCut) dressRoadMantle(w, mantle, tile, point)
  if (compact) return
  for (const start of [0.012, 0.974]) {
    w.flexShell(mantle, gold, 1, 24, (s, t) => {
      const [x, y, z] = point(start + 0.014 * s, t)
      return [x, y, z - 0.003]
    })
  }
}

// The windbreaker uses a separate bias-cut fold over one shoulder. Its
// inner rim meets the shoulder seam, with a flash of citron inside.
function stormFlap(w, arm, material, side) {
  function flap(u, t, offset = 0) {
    const a = lerp(-0.64, 3.91, u)
    const fall = t * 1.61
    const roll = Math.sin(12 * u + 2.1 * t)
    const r = 0.023 + 0.084 * Math.sin(fall) + 0.007 * roll * t + offset
    return [
      side * (Math.sin(a) * r - 0.022 * (1 - t)),
      0.079 + offset * (1 - t) - 0.104 * (1 - Math.cos(fall)) - (0.05 + 0.022 * roll) * t * t - 0.024 * t * Math.cos(a + 0.19),
      Math.cos(a) * r,
    ]
  }
  surface(arm, 'stormFlap', material, 24, 10, (u, t) => [
    ...flap(u, t, -0.002),
    0.028 + 0.249 * u,
    0.486 + 0.100 * t,
    1,
  ])
  // Sweep a pressed fold from the throat down the back of the cape.
  const crease = (u) => 0.73 - 0.34 * Math.sin(5.8 * u) - 0.39 * u
  const tuck = (u, t) => {
    const span = Math.sin(Math.PI * clamp((u - 0.05) / 0.49, 0, 1))
    return span * Math.exp(-158 * (t - 0.56 - 0.39 * u) ** 2)
  }
  w.shell(arm, (u, t) => {
    const d = t - crease(u)
    const light = 0.07 + 0.36 * (1 - t) + 0.53 * Math.exp(-75 * (d + 0.11) ** 2)
    return new T.Color(0x314237).lerp(new T.Color(0x93a472), light)
      .multiplyScalar(1 - 0.50 * Math.exp(-93 * (d - 0.04) ** 2) - 0.52 * tuck(u, t)).getHex()
  }, 24, 14, (u, t) => {
    const ridge = 0.005 * Math.exp(-80 * (t - crease(u) + 0.12) ** 2)
    return flap(u, t, 0.002 + ridge + 0.006 * tuck(u, t + 0.081))
  }, true)
  // A turned edge follows the ridge and tapers into the back fold.
  w.shell(arm, 0x3b5140, 20, 2, (s, t) => {
    const u = s * 0.57
    return flap(u, crease(u) + (0.032 + 0.102 * t) * (1 - s * 0.72), 0.004)
  }, true)
  w.shell(arm, 0xc3b886, 20, 1, (s, t) => {
    const u = s * 0.57
    return flap(u, crease(u) + 0.037 * t * (1 - s * 0.72), 0.005)
  }, true)
  w.shell(arm, 0xd0c8a0, 24, 1, (u, t) => flap(u, 0.96 + 0.04 * t, 0.003), true)
  w.shell(arm, 0xb3ab55, 24, 1, (u, t) => flap(u, 1, 0.003 - 0.023 * t), true)
}

// Ironwright’s folded leather shoulder follows the sleeve through the reach.
// Turn the binding under to the fitted sleeve instead of leaving an open lip.
function smithFold(w, arm, side) {
  function panel(u, t, lift = 0) {
    const a = lerp(-0.71, 3.84, u)
    const fold = Math.sin(Math.PI * t)
    const r = 0.011 + 0.081 * Math.sin(1.72 * t) + 0.007 * fold * Math.sin(12 * u + 2 * t) + lift
    return [
      side * (r * Math.sin(a) - 0.021 * (1 - t)),
      0.060 - 0.081 * (1 - Math.cos(1.69 * t)) - (0.018 + 0.024 * u + 0.009 * Math.sin(9 * u)) * t * t,
      (r + 0.005) * Math.cos(a) - 0.006 * t,
    ]
  }
  w.shell(arm, (u, t) => {
    const d = t - 0.41 - 0.28 * u
    const light = 0.90 - 0.56 * t + 0.25 * Math.exp(-52 * (d + 0.18) ** 2)
    return new T.Color(0x554858).lerp(new T.Color(0xffebd7), light)
      .multiplyScalar(1 - 0.42 * Math.exp(-75 * d ** 2)).getHex()
  }, 24, 10, (u, t) => panel(u, t), true)
  // The narrow facing follows the load line of the cross-body strap.
  w.shell(arm, 0x564759, 2, 9, (u, t) => panel(0.265 + 0.054 * u + 0.096 * t, 0.14 + 0.7 * t, 0.002), true)
  w.shell(arm, 0xc8b5a0, 1, 9, (u, t) => panel(0.275 + 0.008 * u + 0.096 * t, 0.14 + 0.7 * t, 0.003))
  w.shell(arm, 0x372c41, 24, 1, (u, t) => panel(u, 1, -0.037 * t), true)
  w.shell(arm, 0x655567, 24, 1, (u, t) => panel(u, 0.84 + 0.16 * t, 0.0015), true)
  w.shell(arm, 0xc8b5a0, 24, 1, (u, t) => panel(u, 0.855 + 0.043 * t, 0.0024))
}

// The outer thirds of each swatch hold the epaulet and sleeve folds. The
// centre strip holds the glove. Wrap the joins under the arm, out of sight.
// Herald's listening pose turns the two open ends of the sleeve toward
// the camera. Reuse the 24-point hem ring. The last point repeats the
// first at the UV seam. The forearm opening faces the opposite way.
function closeElbow(geo, forearm) {
  const hem = forearm ? 0 : geo.attributes.position.count - 25
  const index = Array.from(geo.index.array)
  for (let i = 1; i < 23; i++) {
    const a = hem + i
    if (forearm) index.push(hem, a, a + 1)
    else index.push(hem, a + 1, a)
  }
  geo.setIndex(index)
}

export function sleeve(w, arm, hand, side, style) {
  const { slim, scout, artist, skin, ink } = style
  const gold = fitting(swatch(style))
  const tile = swatch(style)
  const isBare = slim && (artist || (scout && side === 1) || (tile === 9 && side === -1))
  const bell = artist && tile !== 3 && side === (tile % 2 ? 1 : -1)
  const split = bell && (tile === 4 || tile === 8)
  const windbreaker = tile === 2 && side === -1
  const rolled = tile === 0 || tile === 1
  const listeningArm = tile === 12 && side === -1
  const cuirass = [1, 5, 6].includes(tile)
  const wide = tile !== 0 && side === (tile === 6 || tile === 7 ? 1 : -1)
  const shoulder = slim ? 0.05 : rolled ? 0.06 : 0.064
  const fullness = isBare ? 0 : windbreaker ? 0.022 : rolled ? 0.006 : cuirass ? 0.009 : 0.0045
  const textile = weave('arms', tile, ink, skin)
  const cap = [
    [0.052, 0.032],
    [0.048, 0.47],
    [0.038, 0.77],
    [0.019, 0.96],
    [-0.009, 1.035],
    [-0.052, 1],
    [-0.108, 0.902],
    [-0.159, 0.887],
    [-0.202, 0.825],
    [-0.254, 0.724],
    [-0.289, 0.705],
    [-0.316, 0.715],
    [-0.34, 0.405],
  ]
  const cut = (u, v) => {
    const [y, r] = cap[Math.round(v * (cap.length - 1))]
    const a = tau * (u - 0.5)
    const fold = Math.sin(a * 6 + v * 5) * 0.18 + Math.sin(v * 18 + a * 2) * 0.15
    const radius =
      r * (shoulder + fullness * (1 + fold)) +
      (rolled || windbreaker ? 0.01 * Math.sin(v * Math.PI) ** 2 : 0)
    if (windbreaker) {
      const seat = 1 - 0.095 * smoothstep(y, -0.112, 0.034)
      return [Math.sin(a) * radius * seat, y, Math.cos(a) * radius * 1.112 * seat]
    }
    if (rolled) {
      // The sleeve is supported at the seam. Drop the outer shoulder,
      // slim the bicep and let the cloth gather just above the rolled cuff.
      const outer = Math.sin(a) * side
      const crown = smoothstep(y, -0.12, 0.033)
      const bunch = Math.exp(-(((y + 0.224) / 0.059) ** 2))
      const crease =
        0.006 * Math.sin(63 * y + 1.14 * Math.sin(a * 2)) + 0.0034 * Math.cos(4 * a - 12 * y)
      const sleeve =
        radius * (0.96 - 0.089 * smoothstep(-y, 0.12, 0.245)) + bunch * (0.005 + crease)
      const x = Math.sin(a) * sleeve - side * crown * 0.006
      const h = y - (0.005 + 0.012 * outer) * crown + bunch * 0.008 * Math.sin(a - 1.5)
      return [x, h, Math.cos(a) * sleeve * 1.106]
    }
    return [Math.sin(a) * radius, y, Math.cos(a) * radius * 1.112]
  }
  if (isBare) {
    bareSleeve(w, arm, hand, side, tile, skin)
  } else {
    const cloth = surface(arm, 'sleeve', textile, 24, cap.length - 1, (u, v) => {
      const xyz = cut(u, v)
      const a = tau * (u - 0.5)
      const angle = Math.sin(a - 0.41 * side)
      const front = smoothstep(Math.cos(a - 0.41 * side), -0.52, 0.07)
      // Fold the cloth print around the rolled sleeves, keeping the back
      // slightly darker so the seam stays legible from the travel camera.
      const paint = rolled || windbreaker ? 0.74 + 0.26 * front : front
      const t = (0.053 - xyz[1]) * (windbreaker || rolled ? 2.34 : 1.76)
      const start = tile === 0 ? 0.42 : tile === 1 ? 0.28 : wide ? 0.29 : 0
      return [...xyz, 0.5 + side * (0.33 + 0.132 * side * angle), start + t * (1 - start), paint]
    })
    if (listeningArm) closeElbow(cloth, false)
    // A second fluted leaf provides the silhouette. Its leading edge drops
    // over the sleeve, its back sweeps down behind the deltoid.
    if (windbreaker) {
      stormFlap(w, arm, textile, side)
    } else if (tile === 1 && wide) {
      smithFold(w, arm, side)
    } else if (wide || (cuirass && tile !== 1)) {
      const edge = (u, v, lift = 0) => {
        const a = lerp(-0.59, 3.51, u)
        const fall = cuirass ? (wide ? 0.146 : 0.101) : scout ? 0.156 : 0.121
        const angle = v * 1.85
        const breadth = shoulder + fullness + (wide ? 0.019 : 0.011)
        const r = (0.18 + 0.89 * Math.sin(angle)) * breadth + lift
        const split = 0.009 * Math.sin(u * Math.PI * 4) ** 2
        const x = side * (Math.sin(a) * r + (wide ? 0.011 : 0.004) * v * v - 0.016 * (1 - v))
        const y =
          0.061 -
          0.083 * (1 - Math.cos(angle)) -
          (fall - 0.087 + split + 0.046 * u) * v * v +
          0.018 * Math.sin(a) * v
        const z = Math.cos(a) * (r + 0.005) - 0.008 * v
        return [x, y, z]
      }
      surface(arm, 'epaulet', textile, 24, 10, (u, v) => [
        ...edge(u, v),
        0.5 + side * (0.486 - 0.287 * u),
        v * 0.46,
        1,
      ])
      w.shell(arm, gold, 24, 1, (u, t) => edge(u, 0.987 + 0.013 * t, 0.0007))
    }
  }
  // A roll passes over the elbow seam. It is fixed to the forearm so the
  // lining stays visible when the hand comes forward in a fighting pose.
  const cuff = (angle, t) => {
    const wave = Math.sin(angle * 5 + 0.37) * 0.003 + Math.sin(6.4 * t + angle) * 0.002
    const spread = 0.0625 + wave
    const fold = 0.0017 * Math.cos(4 * Math.PI * t + 0.66 * Math.cos(angle * 2))
    const radius = spread * (1 + 0.071 * Math.sin(t * Math.PI) - 0.19 * t) + fold
    return [
      Math.sin(angle) * radius,
      0.026 - (0.085 + 0.011 * Math.sin(angle)) * t + 0.004 * Math.cos(angle + 1.2),
      Math.cos(angle) * radius * 1.11,
    ]
  }
  if (rolled) {
    const cuffColor = tile === 1 ? 0x656070 : side > 0 ? 0x8d3b43 : 0x392e3c
    w.shell(
      hand,
      (u, v) =>
        new T.Color(cuffColor)
          .multiplyScalar(
            0.78 + 0.13 * Math.sin(5 * v + u * 4) + 0.155 * Math.cos(v * 3.56 * Math.PI),
          )
          .getHex(),
      24,
      10,
      (u, v) => cuff(tau * u, v),
      true,
    )
    w.shell(
      hand,
      0x2d2630,
      24,
      1,
      (u, v) => {
        const [x, y, z] = cuff(tau * u, 1)
        return [x * (1 - 0.52 * v), y + 0.008 * v, z * (1 - 0.52 * v)]
      },
      true,
    )
    // A folded cuff tab and stitch line turn with the forearm.
    const tab = (u, v, offset) => {
      const [x, y, z] = cuff(side * (0.35 + 0.38 * u) + 0.057 * v, 0.04 + 0.74 * v)
      return [x * offset, y, z * offset]
    }
    w.shell(hand, 0x302738, 4, 8, (u, v) => tab(u, v, 1.055), true)
    w.shell(hand, gold, 4, 1, (u, v) => tab(u, 0.79 + 0.04 * v, 1.073), true)
    w.gem(hand, gold, tab(0.5, 0.45, 1.094), [0.006, 0.006, 0.004], null, 'textile')
    w.shell(
      hand,
      tile === 1 ? 0xb6aeb1 : 0xc7aa79,
      24,
      1,
      (u, v) => {
        const [x, y, z] = cuff(tau * u, 0.84 + 0.038 * v)
        return [x * 1.019, y, z * 1.019]
      },
      true,
    )
  }
  const forearm = (u, v, lift = 0) => {
    const a = tau * (u - 0.5)
    const base = slim ? 0.039 : 0.046
    if (rolled || windbreaker) {
      const fold = 0.006 * Math.sin(14 * v + 2 * Math.cos(a * 3))
      const r = windbreaker
        ? 0.046 + (0.026 + fold) * Math.sin(Math.PI * (0.21 + 0.79 * v)) ** 0.7
        : 0.035 + 0.011 * Math.exp(-(((v - 0.31) / 0.34) ** 2)) + 0.006 * smoothstep(v, 0.72, 0.81)
      return [Math.sin(a) * (r + lift), 0.024 - 0.242 * v, Math.cos(a) * (r + lift) * 1.07]
    }
    const folds = bell ? Math.cos(a * 7 - 0.9 * v) * 0.006 * v : 0
    const r =
      base * (1 - 0.15 * v + 0.18 * Math.sin(v * 4.7)) +
      (split ? 0.036 : bell ? 0.071 : tile === 3 ? 0.008 : artist ? 0.026 : 0.012) * v * v +
      folds +
      lift
    let length = 0.253 + (bell ? 0.063 * (1 - Math.cos(a)) : 0.012 * side * Math.sin(a))
    if (split) {
      // Keep the sleeve over the elbow. Lift the back above the glove,
      // leaving two longer points to frame the hand from either side.
      const cut = 0.239 + 0.034 * Math.sin(a) ** 2 - 0.014 * Math.max(0, -Math.cos(a))
      length = lerp(length, cut, smoothstep(v, 0, 0.4))
    }
    const y = 0.031 - length * v
    if (isBare) {
      // Cut the lip away at the elbow crease. The outboard and rear
      // leather rise into the rounded elbow, while the wrist fit stays fixed.
      const lip = 1 - smoothstep(v, 0, 0.42)
      const crook = 0.5 + 0.5 * Math.cos(a)
      const drop = (0.016 + 0.022 * crook - 0.006 * side * Math.sin(a)) * lip
      const radius = r - 0.004 * lip
      return [(u === 0 || u === 1 ? 0 : Math.sin(a)) * radius, y - drop, Math.cos(a) * radius * 1.078]
    }
    return [Math.sin(a) * r, y, Math.cos(a) * r * 1.078]
  }
  const cuffShell = surface(hand, 'bracer', textile, 24, 12, (u, v) => {
    const a = tau * (u - 0.5) - side * 0.39
    const co = Math.cos(a)
    const sleeveX = 0.5 + 0.146 * Math.sin(a)
    // The outer thirds are uninterrupted cloth. Only the middle third
    // contains leather. A short glove leaves the rolled forearm visible.
    const cloth = windbreaker && v <= 0.75
    const x = cloth ? 0.177 + 0.121 * Math.sin(a) : sleeveX
    const t = cloth ? 0.41 + 0.52 * v : lerp(0.526, 0.983, v)
    // Continue the lining back to the elbow, even when a raised wrist
    // reveals the inner lip of the rolled cuff.
    const bare = rolled && v > 0.21 && v < 0.76 ? 1 : 0
    return [...forearm(u, v), x, t, 0.85 + 0.15 * smoothstep(co, -0.38, 0.1), bare]
  })
  if (listeningArm) closeElbow(cuffShell, true)
  // Stitch both piping colors into one textile batch. This leaves the
  // extra wrist joint within the original two trim and glove draws.
  for (const [v, dist, c] of [
    [rolled || windbreaker ? 0.778 : 0.052, 0.052, ink],
    [rolled || windbreaker ? 0.79 : 0.094, 0.011, gold],
    [0.94, 0.059, ink],
    [0.94, 0.011, gold],
  ]) {
    w.shell(hand, c, 24, 1, (u, t) => forearm(u, v + t * dist, c === gold ? 0.0024 : 0.001), true)
  }
  if (split) {
    const thread = tile === 4 ? 0xa8e0df : 0xb99dd5
    w.shell(hand, thread, 32, 1, (u, t) =>
      forearm(u, 0.875 + 0.026 * Math.cos(tau * u * 4) + 0.009 * t, 0.0018), true)
  }
  if (isBare) bracer(w, hand, side, tile, forearm)
}

// Sample two extra pieces from Runekeeper's fitted sash. Merge them with
// the skirt before fitting the knee bends. Both strips inherit all four
// motion channels and the material without extra draw calls.
function wrapLayers(named) {
  const violet = patch(9, 22, (u, t) => {
    const x = -0.112 + 0.082 * u - 0.124 * t - 0.028 * Math.sin(t * 5)
    const over = 0.09 * Math.sin(Math.PI * t * 0.94) + 0.06 * t
    const z = 0.157 + over + 0.028 * u + 0.016 * Math.sin(4 * u)
    return [x, 0.086 - t * (0.76 + 0.064 * u), z, 0.241 + 0.114 * u, 0.2 + 0.79 * t, 1]
  })
  const ivory = patch(14, 19, (u, t) => {
    const a = -0.41 + u * (1.85 - 0.76 * t) + 1.33 * t
    const end = 0.51 + 0.15 * Math.sin(2.59 * u)
    const radius = 0.192 + 0.073 * Math.sin(t * 2.062) + 0.011 * Math.sin(u * 12 - 4 * t)
    return [
      Math.sin(a) * radius,
      0.067 - t * end - 0.061 * u,
      (radius + 0.016) * Math.cos(a) + 0.048 * t,
      0.393 + 0.57 * u,
      0.191 + 0.797 * t,
      1,
    ]
  })
  if (named) {
    stitch(ivory, 14, 13, true)
    stitch(violet, 9, 14, true)
  }
  return [ivory, violet]
}

// Cut the sash over the waist, separate from the long panels at the back.
export function waist(chest, style, w) {
  const tile = swatch(style)
  const { artist, scout, slim, ink } = style
  const side = tile === 2 || tile === 3 ? -1 : tile % 2 ? 1 : -1
  const trouser = !slim
  const drop = [0.103, 0.103, 0.283, 0.339, 0.357, 0.103, 0.351, 0.317, 0.374, 0.365, 0.309, 0.414, 0.103][
    tile
  ]
  const flare = trouser ? 0.009 : tile === 3 ? 0.049 : artist ? 0.089 : scout ? 0.048 : 0.054
  const waist = slim ? 0.179 : tile === 0 ? 0.191 : 0.199
  const rows = style.order < 0 ? 16 : slim ? 14 : 12
  function panel(a, v, lining = false) {
    const f = Math.cos(a),
      s = Math.sin(a)
    const t = smoothstep(v, 0, 0.87)
    const sideFold = side * s
    const drape = trouser
      ? 0.018 * Math.abs(s)
      : 0.041 * sideFold + (artist ? 0.088 : scout ? 0.064 : 0.056) * Math.pow(Math.abs(s), 3)
    const backPleat = !trouser && tile < 4 ? 0.058 * smoothstep(-f, 0.01, 0.55) : 0
    const biasCut =
      style.order < 0 || trouser
        ? 0
        : Math.max(0, f) *
          (tile === 4
            ? -0.077 * Math.sin(2 * a + 0.4)
            : tile === 10
              ? 0.068 * Math.sin(a + 0.7)
              : tile === 2
                ? 0.038 * Math.sin(2 * a - 0.8)
                : 0.03 * sideFold)
    const hem = drop + drape + backPleat + biasCut + 0.014 * Math.sin(3 * a + tile)
    const ribs = (trouser ? 0.002 : 0.004 + 0.006 * t) * Math.sin(13 * a + 1.32 * v) * t
    // Tuck the lower edge into the yoke above the moving legs.
    const taper = trouser ? smoothstep(v, 0.58, 1) : 0
    const x = s * (waist + flare * t + ribs - 0.064 * taper)
    const y = 0.104 - v * hem - 0.012 * Math.cos(a - 0.4) * v
    const z =
      f *
        (0.133 +
          (trouser ? 0.006 : 0.052) * t +
          Math.max(0, f) * t * (trouser ? 0 : 0.028) +
          ribs -
          0.072 * taper) +
      0.006
    // Return along a quiet strip of the print, avoiding a second buckle.
    // Feather the dye at the side seam before changing UV direction.
    const paint = smoothstep(Math.abs(f), 0.04, 0.36)
    const along = f > 0 ? 0.5 + 0.377 * s + 0.083 * a : 0.692 - 0.241 * s
    // The old waist hardware lives in the top half of every atlas cell.
    // Sample the cloth below it, preserving the pinned zero row.
    const named = style.order >= 0
    const texY = named && v > 0 ? 0.51 + 0.47 * v : trouser ? v * 0.68 : v
    // Press the underlayer into the seam beneath the smith’s resting
    // fingers. The fitted webbing above it remains the contact surface.
    const inset =
      lining && tile === 1 ? 0.005 * Math.exp(-5 * (a + 0.84) ** 2) * smoothstep(y, 0.018, 0.053) : 0
    return [
      x - s * inset,
      y,
      z - f * inset,
      along,
      texY,
      named && v <= 1 / rows ? 0 : paint * (f > 0 ? 1 : 0.72),
    ]
  }
  const layers = tile === 3 ? wrapLayers(style.order >= 0) : []
  if (style.order >= 0) layers.push(...fitSash(w, chest, tile, panel))
  // Attach the printed panels after the rigid chest batches, as on the field rig.
  return () =>
    surface(
      chest,
      'panels',
      weave('belts', tile, ink),
      style.order < 0 ? 64 : 56,
      rows,
      (u, v) => panel(tau * (u - 0.5), v, true),
      layers,
      slim && style.order >= 0 ? tile : null,
    )
}

// Cut the trousers across two moving joints. The lower panel starts
// behind the upper one and ends inside the ankle cuff of the boot.
export function trousers(w, hip, knee, side, style) {
  const tile = swatch(style)
  const loose = tile === 1 || tile === 5
  const fabric = loose ? 0x3b3743 : 0x332e38
  const edge = loose ? 0x686170 : 0x594c52
  const tailored = style.order === 0 || style.order === 1
  const leg = (u, v, d = 0) => {
    const a = tau * (u - 0.5)
    const fold = 0.005 * Math.cos(7 * a + 1.7 * v) + 0.004 * Math.cos(3 * a - 2.2 * v)
    const crease = smoothstep(v, 0.53, 1) * 0.006 * Math.cos(27 * v + Math.sin(3 * a + 0.77))
    const radius =
      0.095 -
      0.027 * smoothstep(v, 0.25, 0.84) +
      (loose ? 0.012 : 0.004) * v +
      fold * 0.62 +
      crease * 0.65 -
      0.024 * smoothstep(v, 0.895, 1) +
      d
    const x = Math.sin(a),
      z = Math.cos(a)
    if (tailored) {
      // A shallow bias fold runs from the outside hip into the inseam.
      const bias = (v - 0.24 + 0.12 * x * side) / 0.049
      const tension = Math.exp(-bias * bias) * Math.max(0, z)
      const seat = 1 - smoothstep(v, 0.045, 0.34)
      const quad = Math.sin(Math.PI * v) ** 2
      const hem = smoothstep(v, 0.78, 1)
      // Bring the upper inseams together below the fly; leave the outer
      // thigh straighter. The oblique lower fold cups the patella.
      return [
        x * (radius + 0.014 * seat + 0.005 * quad) - side * 0.018 * seat,
        0.066 - 0.562 * v + hem * (0.017 * x * side - 0.009 * z),
        z * (radius + 0.012 + 0.016 * seat + 0.006 * quad - 0.008 * tension) + 0.013 * v,
      ]
    }
    return [x * radius, 0.05 - 0.535 * v, z * (radius + 0.012) + 0.013 * v]
  }
  const color = (u, v) =>
    new T.Color(fabric)
      .multiplyScalar(
        0.86 +
          0.13 * Math.sin(u * 31 + 3 * v) +
          0.14 * Math.cos(v * 9) * Math.cos(u * 13) +
          0.13 * smoothstep(v, 0.25, 0.64),
      )
      .getHex()
  w.shell(hip, color, 24, 16, leg, true)
  w.shell(
    hip,
    edge,
    1,
    9,
    (u, t) => leg(0.5 + side * (0.202 + 0.006 * u), 0.15 + t * 0.73, 0.003),
    true,
  )
  w.shell(
    hip,
    0x24222b,
    14,
    1,
    (u, t) => leg(0.5 + side * (0.025 + 0.224 * u), 0.348 + 0.16 * u + 0.034 * t, 0.006),
    true,
  )
  w.shell(hip, 0x79675b, 2, 1, (u, t) =>
    leg(0.5 + side * (0.118 + 0.041 * u), 0.411 + 0.03 * u + 0.032 * t, 0.007),
  )
  surface(knee, 'greave', weave('arms', tile, fabric), 24, 18, (u, v) => {
    const a = tau * (u - 0.5)
    const gathers =
      (loose ? 0.0045 : 0.002) *
      Math.cos(v * 24 + 1.63 * Math.sin(a * 2)) *
      smoothstep(v, 0.49, 0.86)
    const roll = 0.003 * Math.sin(8 * a + 1.5 * v)
    const radius =
      0.063 +
      (loose ? 0.011 : 0.003) +
      0.004 * Math.sin(4 * v) +
      0.0034 * Math.sin(22 * v + 2 * Math.cos(a * 3)) * (1 - smoothstep(v, 0.14, 0.33)) +
      roll +
      gathers -
      0.016 * smoothstep(v, 0.56, 0.96)
    // Bury the rim under the moving thigh and round the fabric over the
    // knee before it opens into the calf. The phased fold follows the hem.
    const overlap = tailored ? 1 - smoothstep(v, 0, 0.18) : 0
    const calf = tailored ? 0.006 * Math.sin(Math.PI * smoothstep(v, 0.16, 0.84)) : 0
    const contour = radius - 0.036 * overlap + calf
    const y = 0.025 - 0.426 * v + overlap * (0.024 + 0.011 * side * Math.sin(a))
    return [
      Math.sin(a) * contour,
      y,
      Math.cos(a) * (contour + 0.009) - 0.011 * Math.sin(v * 3),
      0.5 + 0.137 * Math.sin(a),
      0.08 + 0.66 * v,
      0.17,
    ]
  })
  // Bind the gathered trouser leg around the top of the boot.
  w.shell(
    knee,
    0x2a2730,
    20,
    4,
    (u, t) => {
      const a = u * tau,
        r = 0.047 + 0.016 * (1 - t)
      return [r * Math.sin(a), -0.354 - 0.073 * t, (r + 0.005) * Math.cos(a)]
    },
    true,
  )
}

// Front of the boot and folded leather tabs behind the shin. Sample the
// same enamel as the gauntlet so accents survive the distant road view.
export function greave(knee, side, style) {
  const tile = swatch(style)
  const { artist, scout, ink } = style
  const tall = tile === 6 || (artist && tile !== 3)
  surface(knee, 'greave', weave('arms', tile, ink), 24, 12, (u, v) => {
    const a = tau * (u - 0.5)
    const point = Math.cos(a) ** 4
    const start = tall ? 0.031 : tile === 2 ? -0.242 : tile === 3 ? -0.164 : -0.1
    const top =
      start + (tall ? 0.038 : 0.023) * point - 0.04 * (1 - Math.cos(a)) - 0.006 * side * Math.sin(a)
    const y = lerp(top, -0.412, v)
    const bend = Math.exp(-(((y + 0.123) / 0.171) ** 2))
    const r = (scout ? 0.046 : 0.048) + 0.021 * bend
    const z = Math.cos(a) * (r + 0.008 * point) - 0.01 * bend
    return [
      r * Math.sin(a),
      y,
      z,
      0.5 + 0.17 * Math.sin(a - 0.09 * side),
      lerp(0.586, 0.992, v),
      0.24 + 0.76 * smoothstep(Math.cos(a), -0.28, 0.24),
    ]
  })
}
