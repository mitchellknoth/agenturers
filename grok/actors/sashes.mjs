// Each cut sets the fastening angle, bias across the hips, and fall of its free end.
// The scout and smith close away from the hand resting on the belt.
import { Color, MathUtils } from 'three'
import { patch } from './cloth.mjs'

const { lerp } = MathUtils
const tau = 2 * Math.PI
const cuts = [
  // Closure, ground, facing, metal, closure angle, bias, depth, tail length.
  ['frog', 0x853341, 0xc66c58, 0xe3c395, -0.46, 0.023, 0.058, 0.3],
  ['slide', 0x43495b, 0x788497, 0xb7c3cd, 0.45, -0.011, 0.06, 0.24],
  ['toggle', 0x59634a, 0x97a16c, 0xd5bf83, -0.67, 0.031, 0.045, 0.31],
  ['knot', 0x65516e, 0xc7b3ce, 0xe3cce7, -0.43, -0.029, 0.056, 0.39],
  ['wing', 0x3b6470, 0x9bd1d3, 0xd4dfdc, 0.49, 0.028, 0.062, 0.39],
  ['slide', 0x3e4e60, 0x657b85, 0xbdc9ce, -0.48, 0.016, 0.054, 0.23],
  ['frog', 0x48645e, 0x819787, 0xbfc4a0, 0.55, -0.022, 0.055, 0.33],
  ['toggle', 0x70394a, 0xab6c75, 0xcfac88, -0.49, -0.03, 0.049, 0.27],
  ['knot', 0x40486a, 0x858baa, 0xbdbbd4, 0.3, 0.029, 0.062, 0.39],
  ['frog', 0x715849, 0xb7a089, 0xd8c9ad, -0.49, 0.021, 0.055, 0.35],
  ['crescent', 0x285547, 0xa9a578, 0xd1b67c, -0.61, -0.032, 0.066, 0.42],
  ['wing', 0x704951, 0xb37f80, 0xdebaa4, 0.37, -0.026, 0.063, 0.35],
  ['toggle', 0x675059, 0xa28276, 0xdab48b, 0.64, 0.026, 0.049, 0.28],
]

export function fitSash(w, chest, tile, shell) {
  const [cut, ground, facing, metal, seat, bias, depth, length] = cuts[tile]
  const sign = Math.sign(seat)
  const dye = new Color(ground),
    light = new Color(facing),
    mix = new Color()
  // Sample the skirt at the actual strip height. A thinner seam at the
  // sides keeps the pressure point under resting fingers close to the body.
  function band(a, t, lift = 0) {
    const f = Math.cos(a),
      s = Math.sin(a)
    const front = Math.max(0, f)
    const crown = cut === 'knot' || cut === 'crescent' ? 0.024 : cut === 'frog' ? 0.016 : 0.01
    const top = 0.106 + bias * s + crown * front + 0.008 * Math.cos(a - seat)
    const gather = Math.exp(-8 * (1 - Math.cos(a - seat)))
    const width =
      depth * (0.54 + 0.29 * front + 0.19 * Math.cos(a + 0.37)) * (1 - 0.31 * gather) +
      (cut === 'slide' ? 0.008 : 0.019) * front * (1 - gather)
    const sashWing = cut === 'wing' || cut === 'knot'
    const lap = sashWing
      ? 0.034 * front * (1 - gather)
      : cut === 'slide'
        ? 0.018 * front * (0.5 + 0.5 * Math.sin(3 * a))
        : cut === 'crescent'
          ? 0.041 * front * (1 - gather)
          : 0
    const y = top - (width + lap) * t
    const bottom = shell(a, 1)[1]
    const v = MathUtils.clamp((0.104 - y) / (0.104 - bottom), 0, 1)
    const [x, , z] = shell(a, v)
    const pleat = 0.0024 * Math.cos(2 * Math.PI * (1.3 * t + 0.21 * Math.sin(a - seat)))
    const scoutTuck = tile === 2 || tile === 7 ? 0.009 * Math.exp(-7 * (a - 0.85) ** 2) : 0
    const tuck =
      tile === 1
        ? 0.0068 * Math.exp(-5 * (a + 0.84) ** 2)
        : tile === 0
          ? 0.023 * MathUtils.smoothstep(Math.abs(a), 0.57, 1.18)
          : scoutTuck
    const relief = 0.0005 + (0.005 + pleat) * front + lift - tuck - 0.24 * Math.max(0, y - 0.104)
    return [x + s * relief, y, z + f * relief]
  }
  const pressed = tile <= 4 || tile === 10
  const face = (u, t) => {
    const a = tau * (u - 0.5)
    if (pressed) {
      // Bias folds gather into the fastening and open across the far hip.
      const across = Math.sin(a - seat)
      const ridge = 0.43 + 0.29 * across
      const dart = Math.exp(-(((t - ridge) / 0.21) ** 2))
      const depth = Math.exp(-(((t - ridge - 0.26) / 0.25) ** 2))
      return mix.copy(dye)
        .lerp(light, 0.1 + 0.42 * dart + 0.12 * (1 - t))
        .multiplyScalar(0.9 + 0.1 * Math.cos(a) - 0.24 * depth)
        .getHex()
    }
    const folded = 0.5 + 0.5 * Math.cos(tau * (1.3 * t + 0.25 * Math.sin(a - seat)))
    return mix
      .copy(dye)
      .lerp(light, 0.06 + 0.47 * folded * Math.max(0, Math.cos(a)))
      .getHex()
  }
  w.shell(chest, face, 32, 4, (u, t) => band(tau * (u - 0.5), t), true)
  // Turn the opening in to the coat. The top edge should read as a bound
  // piece of fabric even from an elevated camera looking down on a pilot.
  w.shell(
    chest,
    ground,
    32,
    1,
    (u, t) => {
      const a = tau * (u - 0.5),
        p = band(a, 0, -0.021 * t)
      p[1] -= 0.006 * t
      return p
    },
    true,
  )
  // A piping return follows the sloped edge beneath the closure.
  const bound = cut === 'slide' || cut === 'toggle' ? 0.82 : 0.14
  w.shell(chest, facing, 32, 1, (u, t) => band(tau * (u - 0.5), bound + 0.045 * t, 0.0011), true)
  // A stitched overlap travels from the keeper diagonally across the
  // front. It narrows to a tucked point well before the hand at the hip.
  const angleSpan = cut === 'slide' ? 0.86 : cut === 'frog' ? 1.65 : 1.9
  function turnback(u, t) {
    const arch = Math.sin(Math.PI * u)
    const lip = Math.exp(-((t - 0.17) ** 2) * 50)
    const shadow = Math.exp(-((t - 0.78) ** 2) * 19)
    return mix.copy(dye)
      .lerp(light, 0.41 + 0.47 * lip + 0.1 * arch)
      .multiplyScalar(1 - 0.3 * shadow)
      .getHex()
  }
  w.shell(
    chest,
    pressed ? turnback : facing,
    13,
    pressed ? 4 : 2,
    (u, t) => {
      const arc = Math.sin(Math.PI * u)
      const breadth = cut === 'slide' ? 0.14 : cut === 'wing' ? 0.68 : 0.4
      return band(
        seat - sign * angleSpan * u,
        0.32 + 0.51 * u + (t - 0.5) * breadth * arc,
        0.0018 + 0.0016 * arc,
      )
    },
    true,
  )
  const pin = (u, t, lift = 0) => band(seat + u, 0.47 + t, lift + 0.0045)
  if (cut === 'slide') {
    // Two brushed jaws fasten the canvas. Leave open webbing between them.
    for (const edge of [-1, 1])
      w.shell(chest, metal, 4, 3, (u, t) =>
        pin(edge * (0.1 + 0.07 * u) + 0.038 * t, -0.41 + 0.82 * t, 0.0015 * Math.sin(Math.PI * u)),
      )
  } else if (cut === 'frog' || cut === 'toggle') {
    // Braided frog loops interlock; the field toggle crosses its single eye.
    const eyes = cut === 'frog' ? [-0.09, 0.09] : [0]
    for (const offset of eyes)
      w.shell(chest, metal, 16, 2, (u, t) => {
        const a = tau * u,
          radius = 0.71 + 0.29 * t
        return pin(offset + 0.12 * radius * Math.cos(a), 0.29 * radius * Math.sin(a), 0.002)
      })
    if (cut === 'frog')
      w.shell(chest, metal, 3, 2, (u, t) => pin(-0.032 + 0.064 * u, -0.24 + 0.48 * t, 0.004))
    if (cut === 'toggle')
      w.shell(
        chest,
        light.getHex(),
        6,
        2,
        (u, t) => pin((u - 0.5) * 0.31, -0.23 + 0.42 * u + 0.11 * t, 0.005),
        true,
      )
  } else {
    // Pearl fold, paired vanes or an open crescent; the cut of the
    // textile remains visible through each fastening.
    if (cut === 'knot') {
      // Bias binding pinches a pair of satin folds into a long rhombus.
      for (const side of [-1, 1])
        w.shell(
          chest,
          facing,
          8,
          3,
          (u, t) =>
            pin(
              side * (0.04 + 0.23 * u),
              0.36 * (2 * t - 1) * Math.sin(Math.PI * u) - 0.18 * u,
              0.003 + 0.005 * Math.sin(Math.PI * u),
            ),
          true,
        )
      w.shell(chest, metal, 4, 2, (u, t) => {
        const a = tau * u,
          radius = 0.63 + 0.37 * t
        return pin(0.102 * radius * Math.cos(a), 0.39 * radius * Math.sin(a), 0.009)
      })
    } else {
      const wings = cut === 'crescent' ? [1] : [-1, 1]
      for (const edge of wings)
        w.shell(chest, metal, 12, 3, (u, t) => {
          const arc = Math.sin(Math.PI * u)
          return pin(
            edge * 0.29 * u,
            (cut === 'crescent' ? 0.38 : 0.12) -
              0.5 * u +
              arc * (0.15 + (cut === 'crescent' ? 0.73 : 0.42) * t),
            0.002 + 0.003 * arc,
          )
        })
    }
  }

  if (tile === 0 || tile === 1) return workAndDressPanels(tile, band)
  // The free tab grows from the fastening. Sample a quiet piece of each
  // pilot's existing printed cloth. All layers acquire the skirt's four bends.
  if (tile === 2 || tile === 3) return [] // Existing satchel webbing and long two-color wrap.
  const span = cut === 'slide' ? 0.8 : cut === 'wing' ? 1.03 : cut === 'crescent' ? 0.85 : 0.66
  const swatch = [0.92, 0.77, 0.13, 0.25, 0.79, 0.57, 0.28, 0.77, 0.21, 0.77, 0.19, 0.81, 0.8][tile]
  function tab(u, t) {
    const fan = cut === 'wing' || cut === 'slide' ? 1 + 0.23 * t : 1 - 0.52 * t
    const a = seat + sign * ((u - 0.5) * span * fan + (cut === 'crescent' ? -0.58 : 0.34) * t)
    const root = band(a, 0.88)
    const leaf =
      cut === 'slide'
        ? 0.74 + 0.26 * u
        : cut === 'wing'
          ? 0.28 + 0.72 * u
          : cut === 'crescent'
            ? 0.55 + 0.45 * Math.sin(Math.PI * u * 0.72)
            : 0.75 + 0.25 * (1 - Math.abs(2 * u - 1))
    const down = length * t * leaf * (cut === 'slide' ? 0.77 : 1)
    const flow = Math.sin(Math.PI * t * 0.91)
    const side = Math.sin(a),
      front = Math.cos(a)
    const spread = 0.006 + flow * (0.018 + 0.006 * Math.cos(tau * u)) + 0.02 * t
    const y = root[1] - down
    const isShort = tile === 5 || tile === 12
    const support = isShort ? root : shell(a, MathUtils.clamp((0.104 - y) / (0.104 - shell(a, 1)[1]), 0, 1))
    const ease = (isShort ? spread : 0.0035 + 0.006 * flow + 0.003 * t) * MathUtils.smoothstep(t, 0, 0.12)
    return [
      support[0] + side * ease,
      y,
      support[2] + front * (ease + 0.004 * flow),
      swatch + 0.13 * (u - 0.5),
      0.55 + 0.34 * t,
      1,
    ]
  }
  return [
    patch(6, 11, tab),
    patch(1, 11, (u, t) => {
      const p = tab(0.065 + 0.045 * u, t)
      p[2] += 0.0018
      p[3] = tile === 10 ? 0.29 : tile === 4 ? 0.16 : swatch + 0.064
      return p
    }),
  ]
}

// A captain's bias-cut standard hangs from the closure. The smith wears
// a short, square tool skirt with a folded pocket opening on the far hip.
function workAndDressPanels(tile, band) {
  const captain = tile === 0
  function cut(u, t) {
    const angle = captain
      ? -0.62 + 1.16 * u + 0.29 * t - 0.20 * u * t
      : -0.08 + 1.02 * u - 0.10 * t
    const root = band(angle, 0.9)
    const hem = captain
      ? 0.215 + 0.14 * u + 0.025 * Math.sin(Math.PI * u)
      : 0.212 + 0.034 * u - 0.035 * Math.max(0, 1 - 5 * u)
    const flare = (captain ? 0.037 : 0.052) * Math.sin(1.65 * t)
    const pleat = 0.008 * Math.sin(Math.PI * u) * Math.sin(Math.PI * t)
    return [
      root[0] + Math.sin(angle) * flare,
      root[1] - hem * t,
      root[2] + Math.cos(angle) * flare + pleat + (captain ? 0.021 : 0.054) * Math.sin(1.65 * t),
      captain ? 0.81 + 0.145 * u + 0.035 * t : 0.08 + 0.39 * u,
      0.55 + 0.34 * t,
      1,
    ]
  }
  const layers = [patch(9, 12, cut)]
  if (captain) {
    // A warm turned edge follows the longer corner down to the foot.
    layers.push(patch(2, 12, (u, t) => {
      const p = cut(0.89 + 0.055 * u, t)
      p[2] += 0.002
      p[3] = 0.80 + 0.035 * u
      p[4] = 0.21
      return p
    }))
  } else {
    layers.push(patch(8, 3, (u, t) => {
      const p = cut(0.12 + 0.8 * u, 0.32 + 0.10 * u + t * (0.10 + 0.15 * Math.sin(Math.PI * u)))
      p[2] += 0.003 + 0.003 * t
      p[3] = 0.72 + 0.25 * u
      p[4] = 0.42 + 0.28 * t
      return p
    }))
  }
  return layers
}
