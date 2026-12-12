import { bakeContact } from './contact-print.mjs'
import * as T from 'three'
import { bakeFringe } from './face-paint.mjs'
import { forge, joint } from './forge.mjs'
import { greave, sleeve, waist, trousers } from './vestments.mjs'
import { pilotLegwear, pilotShoe } from './legwear.mjs'
import { livery } from './livery.mjs'
import { glovePalm } from './glove-palm.mjs'
import { curl, palmShape, setHandProp } from './hand-poses.mjs'
import { weightCostume } from './waist-rig.mjs'
import { portrait } from './portrait.mjs'

const tau = Math.PI * 2
const dark = 0x222130
// Each ring is [height, half width, half depth, sagittal offset].
function section(w, bone, color, rings, fold) {
  w.shell(
    bone,
    color,
    16,
    rings.length - 1,
    (u, v) => {
      const [y, x, z, d = 0] = rings[Math.round(v * (rings.length - 1))]
      return [x * Math.sin(u * tau), y, z * Math.cos(u * tau) + d]
    },
    true,
    fold,
  )
}

function legs(w, body, side, style) {
  const { artist, scout, order, gold, ink, slim } = style
  const hip = joint(body, 'hip' + side, side * (slim ? 0.086 : 0.095), 0.99, 0)
  const knee = joint(hip, 'knee' + side, 0, -0.45, 0.015)
  const ankle = joint(knee, 'ankle' + side, 0, -0.438, 0)
  let bootLeather
  if (order >= 0) bootLeather = pilotLegwear(w, hip, knee, side, style)
  else if (!slim) trousers(w, hip, knee, side, style)
  else {
    const high = 0x453c50
    section(w, hip, high, [
      [0.066, 0.068, 0.081],
      [0.005, 0.096, 0.106],
      [-0.088, 0.095, 0.1],
      [-0.21, 0.082, 0.086],
      [-0.299, 0.063, 0.069],
      [-0.32, 0.045, 0.051],
    ])
    section(w, hip, dark, [
      [-0.203, 0.088, 0.093],
      [-0.239, 0.083, 0.089],
      [-0.29, 0.073, 0.078],
      [-0.45, 0.052, 0.052, 0.014],
    ])
    section(w, hip, gold, [
      [-0.216, 0.088, 0.093],
      [-0.221, 0.088, 0.093],
    ])
    section(w, knee, dark, [
      [0.044, 0.045, 0.05],
      [-0.01, 0.054, 0.059],
      [-0.116, 0.063, 0.063, -0.014],
      [-0.19, 0.061, 0.057, -0.02],
      [-0.342, 0.039, 0.045, -0.012],
      [-0.442, 0.039, 0.041, 0],
    ])
    greave(knee, side, style)
  }
  const armored = !artist && !scout
  const smith = order === 1
  const leather = bootLeather ?? (armored ? 0x302b30 : scout ? 0x393934 : 0x34303c)
  const metal = scout ? 0x837f66 : 0x797374
  // Transverse sections of a shoe last. The waist narrows behind the ball,
  // and the toe slopes toward the little-toe side of each foot.
  const last = [
    // z, half breadth, upper height, bottom of sole, top of sole
    [-0.064, 0, -0.084, -0.084, -0.084],
    [-0.058, 0.031, -0.018, -0.111, -0.081],
    [-0.043, 0.043, 0.031, -0.115, -0.077],
    [-0.014, 0.043, 0.047, -0.115, -0.074],
    [0.009, 0.037, 0.045, -0.114, -0.073],
    [0.016, 0.035, 0.039, -0.091, -0.073],
    [0.044, 0.036, 0.015, -0.087, -0.073],
    [0.075, 0.044, -0.016, -0.101, -0.084],
    [0.107, 0.052, -0.041, -0.115, -0.097],
    [0.139, 0.051, -0.057, -0.115, -0.099],
    [0.169, 0.039, -0.066, -0.110, -0.095],
    [0.192, 0.019, -0.075, -0.101, -0.090],
    [0.201, 0, -0.087, -0.087, -0.087],
  ]
  const width = smith ? 1.08 : armored ? 1.01 : scout ? 0.96 : 0.84
  function shoePoint(u, v, sole) {
    const row = v * (last.length - 1)
    const index = Math.min(Math.floor(row), last.length - 2)
    const [z, radius, top, bottom, welt] = last[index].map((value, i) =>
      T.MathUtils.lerp(value, last[index + 1][i], row - index))
    const sin = Math.sin(u * tau), cos = Math.cos(u * tau)
    const tip = T.MathUtils.smoothstep(z, 0.08, 0.20)
    const x = radius * width * Math.sign(sin) * Math.abs(sin) ** 0.75 - side * 0.008 * tip
    const h = sole ? welt : top
    const low = sole ? bottom + (armored ? 0 : 0.003 * Math.sin(Math.PI * v)) : welt - Math.min(0.003, radius)
    // Flat heel and tread contact; a slim welt catches light at the edge.
    const base = sole && bottom === -0.115 ? bottom : low
    const rise = sole ? T.MathUtils.smoothstep(cos, -0.28, 0.25) : Math.max(0, cos) ** 0.71
    return pilotShoe(order, [x * (sole ? 1.035 : 1), base + rise * (h - base), z],
      T.MathUtils.smoothstep(z, 0.14, 0.20), sole)
  }
  w.shell(ankle, (u, v) => {
    if (v < 0.27) return 0x28272f
    if (armored && v > 0.78) return 0x443c40
    // Medial seam between the instep and outer vamp on the lighter boots.
    const panel = Math.sin((u + 0.5) * tau) * side
    return !armored && panel > 0.27 + 0.40 * v ? ink : leather
  }, 16, last.length - 1, (u, v) => shoePoint(u + 0.5, v, false), true)
  w.shell(ankle, (u, v) => {
    if (scout && v >= 0.75 && Math.cos((u + 0.5) * tau) > -0.29) return 0x858354
    return Math.abs(Math.cos(u * tau)) < 0.20 ? 0x696065 : 0x24242d
  },
    12, last.length - 1, (u, v) => shoePoint(u + 0.5, v, true), true)
  section(w, ankle, leather, [
    [0.069, 0.039, 0.042], [0.027, 0.041, 0.045],
    [-0.006, 0.042, 0.047], [-0.048, 0.033, 0.044, 0.004],
  ])
  // Fit the details to the same last as the vamp, including over its
  // curved instep. Nothing extends into the shin or below the outsole.
  function inset(u, v) {
    const p = shoePoint(u, v, false)
    p[0] += 0.0014 * Math.sin(u * tau)
    p[1] += 0.0015
    return p
  }
  function binding(center, width, span, shade, skew = 0) {
    w.shell(ankle, shade, 10, 1, (u, v) => inset((u - 0.5) * span,
      center + skew * (u - 0.5) + (v - 0.5) * width), true)
  }
  if (smith) {
    // Low crossed laces set between the quarters, with no dangling ends.
    for (let i = 0; i < 4; i++) {
      const center = 0.45 + i * 0.069
      binding(center, 0.012, 0.26, 0x968d7f, 0.1)
      binding(center + 0.008, 0.012, 0.26, 0x66574f, -0.1)
    }
  } else if (scout && order >= 0) {
    // A split tongue flows from the outside quarter into the toe. Fit
    // its two edges to the curved last so it flexes with the planted foot.
    const veil = order === 10
    const dye = veil ? 0xae946b : order === 2 ? 0x747658 : leather
    w.shell(ankle, dye, 6, 10, (u, v) => {
      const edge = (u - 0.5) * (veil ? 0.29 : 0.23) * Math.sin(Math.PI * v)
      return inset(side * (0.13 - 0.18 * v) + edge, 0.35 + 0.50 * v)
    }, true)
    binding(0.51, 0.018, 0.38, metal, 0.14 * side)
  } else if (scout) {
    binding(0.52, 0.056, 0.52, 0x505044, 0.065 * side)
    binding(0.67, 0.031, 0.43, 0x6d7050, -0.055 * side)
  } else if (armored) {
    binding(0.747, 0.018, 0.51, 0x605258, 0.02 * side)
  } else {
    // Two fine quarter seams meet at the pointed throat of the dress boot.
    for (const edge of [-1, 1])
      w.shell(ankle, 0x5a5361, 1, 12, (u, v) =>
        inset(edge * (0.012 + 0.19 * (1 - v)) + (u - 0.5) * 0.008, 0.46 + 0.33 * v), true)
  }
  if (!artist) {
    section(w, ankle, scout ? 0x49483d : 0x3d353b, [
      [0.029, 0.044, 0.048], [0.008, 0.046, 0.050],
    ])
    // A single flat rectangular buckle on the outer quarter.
    const x = side * 0.045
    const corners = [[x,0.029,-0.017],[x,0.029,0.008],[x,0.010,0.008],[x,0.010,-0.017]]
    corners.forEach((p, i) => w.rod(ankle, metal, p, corners[(i + 1) % 4], 0.0023))
  }
}

function glove(w, hand, side, { skin, artist, scout, order }, held) {
  const openFingers = artist || scout || order === 1
  const ungloved = order === 3 && side === 1
  const leather = artist ? 0x34303c : scout ? 0x383631 : 0x302c32
  const beltHand = (order === 1 && side === -1) || (order === 2 && side === 1)
  const offering = order === 0 && side === 1
  const metal = order === 10 || order === 0 ? 0xc7a575 : order === 3 ? 0xb9a5c6 : 0x978e84
  const warden = order === 0 || order === 1
  // Ease the smith’s palm over the wrist, leaving the forearm cuff fixed.
  const wristDepth = (y) => (order === 1 ? 0.15 * Math.max(0, -0.236 - y) : 0)
  const nail = new T.Color(skin).lerp(new T.Color(0xf1c0ad), 0.36).getHex()
  const pad = new T.Color(skin).lerp(new T.Color(0xb47668), 0.16).getHex()
  glovePalm(w, hand, side, {
    order,
    skin,
    leather,
    metal,
    bare: ungloved,
    wristDepth,
    closed: held ? palmShape(side) : undefined,
  })
  // A continuous tapered section bends around the finger pads. The frame
  // follows the tangent so the distal section can turn back toward the palm.
  function contour(path, radii, thumb, folded) {
    const curve = new T.CatmullRomCurve3(
      path.map(([x, y, z]) => new T.Vector3(x, y, z + (folded ? 0 : wristDepth(y)))),
    )
    const samples = [0, 0.14, 0.245, 0.27, 0.32, 0.46, 0.57, 0.68, 0.76, 0.86, 0.93, 0.978, 1]
    const frames = radii.map((r, i) => {
      const t = samples[i]
      const along = curve.getTangent(t)
      const across = folded ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0)
      across.addScaledVector(along, -across.dot(along)).normalize()
      return { center: curve.getPoint(t), across, pad: along.clone().cross(across), r }
    })
    return (u, v, lift = 0) => {
      const t = v * (frames.length - 1)
      const at = (i) => {
        const f = frames[i]
        return f.center
          .clone()
          .addScaledVector(f.across, (f.r + lift) * Math.cos(tau * u))
          .addScaledVector(f.pad, -(f.r * (thumb ? 0.88 : 0.78) + lift) * Math.sin(tau * u))
      }
      const i = Math.floor(t)
      const p = at(i)
      if (i < frames.length - 1 && t > i) p.lerp(at(i + 1), t - i)
      return p.toArray()
    }
  }
  // Keep the leather edge, knuckles and fingertip stations. The shafts
  // between these interpolate cleanly in both grip shapes.
  const stations = [0, 2, 3, 4, 6, 8, 9, 10, 11, 12]
  function digit(index, path, radii) {
    function pigment(u, v) {
      const back = Math.sin(tau * u)
      if (!ungloved && (!openFingers || v < 3 / 12)) {
        if (openFingers && v >= 2 / 12) return order === 2 ? 0x756c54 : 0x655b59
        return leather
      }
      return back < -0.38 || (v > 0.43 && v < 0.6) ? pad : skin
    }
    const open = contour(path, radii, index === 4, false)
    const closed = held ? contour(curl(side, index), radii, index === 4, true) : undefined
    const sampled = (surface) => (u, v) =>
      surface(u, stations[Math.round(v * (stations.length - 1))] / (radii.length - 1))
    const columns = 10
    const finger = w.shell(
      hand, sampled(pigment), columns, stations.length - 1, sampled(open), true, closed && sampled(closed),
    )
    // Rows on the wrist stay indexed in both poses, including the seam sample.
    if (openFingers) finger.userData.skinFrom = ungloved ? 0 : (columns + 1) * stations.indexOf(3)
    function inset(color, cols, rows, pattern) {
      const project = (shape) => (u, v) => shape(...pattern(u, v))
      w.shell(hand, color, cols, rows, project(open), color === nail ? 'skin' : true, closed && project(closed))
    }
    if (openFingers) {
      // Lay the nail along the last phalanx. The crescent at each end
      // tapers into the pad in both the open and wrapped shapes.
      inset(nail, 2, 4, (u, v) => [
        0.25 + (u - 0.5) * 0.31 * Math.sin(Math.PI * v) ** 0.55,
        0.66 + 0.23 * v,
        0.00065,
      ])
    }
    if ((order === 10 || ungloved) && index === 2) {
      inset(metal, 8, 2, (u, v) => [u, 0.4 + 0.041 * v, 0.0009 + 0.0006 * Math.sin(Math.PI * v)])
    }
  }
  for (let j = 0; j < 4; j++) {
    const x = side * (j - 1.5) * 0.0185
    const y = -0.287 - 0.01 * Math.sin((j + 0.45) * 0.87)
    const length = (beltHand ? [0.07, 0.077, 0.069, 0.055] : [0.078, 0.086, 0.077, 0.059])[j]
    const bend =
      (offering ? 0.012 : artist ? 0.019 : scout ? 0.028 : 0.034) + j * (offering ? 0.012 : 0.006)
    const fan = offering ? 1.44 : beltHand ? 1.22 : scout ? 1.29 : 1.21
    const r = (warden ? 0.0111 : 0.0102) - j * 0.00065
    digit(
      j,
      [
        [x, y, 0.003],
        [x * 1.09, y - length * 0.32, 0.007],
        [x * (1.08 + (fan - 1) * 0.42), y - length * 0.66, 0.006 + bend * 0.4],
        [x * fan, y - length * 0.86, 0.007 + bend * 0.78],
        [
          x * (fan - 0.055),
          y - length * (warden ? 0.95 : 1.02) + 0.001 * j,
          0.008 + bend * (warden ? 1.26 : 1),
        ],
      ],
      [
        r,
        r,
        r * 0.99,
        r * 0.92,
        r * 0.86,
        r * 0.91,
        r * 0.94,
        r * 0.78,
        r * 0.74,
        r * 0.72,
        r * 0.66,
        r * 0.45,
        0,
      ],
    )
  }
  digit(
    4,
    [
      [-side * 0.02, -0.258, 0.003],
      [-side * 0.034, -0.272, 0.011],
      [-side * (offering ? 0.051 : 0.044), -0.289, 0.021],
      [-side * (offering ? 0.058 : 0.048), -0.306, 0.029],
      [-side * (offering ? 0.057 : 0.047), -0.321, 0.038],
    ],
    [0.015, 0.014, 0.0138, 0.0124, 0.012, 0.012, 0.0117, 0.0105, 0.0097, 0.0094, 0.0087, 0.0062, 0],
  )
}

const cuts = [
  'marshal',
  'ironwright',
  'pathfinder',
  'runekeeper',
  'glasswing',
  'watchtower',
  'aegis',
  'thorn',
  'astrolabe',
  'oathkeeper',
  'goldveil',
  'augur',
  'herald',
]
export function buildAdventurer(kind, design, alias, palette, equip) {
  const w = forge({ metalness: 0.32, roughness: 0.42, illustrated: true })
  const key = design ? alias.trim().toLowerCase() : null
  const order = cuts.indexOf(key),
    artist = kind === 'seer',
    scout = kind === 'ranger'
  const slim = artist || (scout && key !== 'herald') || key === 'oathkeeper' || key === 'aegis'
  const model = new T.Group(),
    body = joint(model, 'body')
  const chest = joint(body, 'chest', 0, 0.99, 0)
  const head = joint(chest, 'head', 0, slim ? 0.681 : 0.714, 0.025)
  const mantle = joint(chest, 'mantle', 0, 0.509, -0.105)
  // Broaden the face together with its hairline and ears. Keep the
  // vertical scale independent so the jaw can turn above the collar.
  head.scale.set(slim ? 0.566 : 0.572, slim ? 0.544 : 0.546, 0.55)
  const [base, , gold, cloth, glow] = palette
  const ink = new T.Color(base).lerp(new T.Color(0x110f1f), 0.52).getHex()
  const accent =
    [
      0x9c273c, 0x3c4757, 0x536253, 0x695793, 0xdaf5f1, 0x345379, 0x3b766e, 0x952d50, 0x2c5a87,
      0xf2e6da, 0xdaab65, 0x7f374f, 0xa53640,
    ][order] ?? cloth
  const skin = portrait(w, head, kind, key, glow)
  const style = { skin, slim, artist, scout, order, ink, gold, cloth, glow, accent }
  livery(w, chest, mantle, style)
  if (order === 0 || order === 1) {
    // The seat retreats behind the two thigh panels. At the inseam the
    // hem rises into a shallow saddle instead of hanging below both legs.
    const fabric = order === 1 ? 0x3b3743 : 0x332e38
    w.shell(body, fabric, 32, 10, (u, row) => {
      const v = Math.min(1, row * 1.25)
      const underside = Math.max(0, row * 5 - 4)
      const a = tau * u
      const side = Math.sin(a)
      const seat = Math.cos(a)
      const tuck = T.MathUtils.smoothstep(v, 0.42, 1)
      const width = 0.172 + 0.012 * Math.sin(Math.PI * v) - 0.024 * tuck
      const depth = 0.114 + 0.006 * Math.sin(Math.PI * v) - 0.049 * tuck
      return [
        side * width,
        1.067 - (0.111 + 0.04 * side * side) * v - 0.006 * underside,
        seat * depth * (1 - underside) - 0.008 * v,
      ]
    }, true)
  } else if (!slim) {
    // The yoke bridges the two independently posed trouser legs.
    section(w, body, order === 1 || order === 5 ? 0x3b3743 : 0x332e38, [
      [1.045, 0.163, 0.093],
      [0.99, 0.182, 0.12],
      [0.953, 0.141, 0.099],
      [0.932, 0.085, 0.064],
      [0.925, 0.037, 0.023],
      [0.925, 0, 0],
    ])
  }
  const hands = []
  for (const side of [-1, 1]) {
    legs(w, body, side, style)
    const arm = joint(chest, 'arm' + side, side * (slim ? 0.172 : 0.193), slim ? 0.48 : 0.506, 0)
    const hand = joint(arm, 'hand' + side, 0, -0.309, 0.008)
    sleeve(w, arm, hand, side, style)
    // Author everything in the same forearm space and pivot at the cuff.
    const wrist = joint(hand, 'wrist' + side)
    wrist.pivot = new T.Vector3(0, -0.224, 0)
    const grip = joint(wrist, 'grip' + side, 0, -0.31, 0.036)
    grip.scale.setScalar(0.76)
    const held = setHandProp(w, grip, kind, key, side, ink, gold)
    glove(w, wrist, side, style, held)
    hands.push(grip)
    equip(w, grip, kind, side, design, palette)
  }
  design?.dress?.({
    ...w,
    left: hands[0],
    right: hands[1],
    iron: ink,
    steel: palette[1],
    trim: gold,
    cloth,
    rune: glow,
  })
  const attachWaist = waist(chest, style, w)
  w.finish()
  // Only chest fittings are batched now. The belt moves with the hips.
  bakeContact(chest, 'jacket', 'relief', { originY: 0.225, minZ: 0.021, soften: true })
  attachWaist()
  weightCostume(chest, slim)
  bakeFringe(head)
  return model
}
