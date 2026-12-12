// Each cut sets the fastening angle, bias across the hips, and fall of its free end.
// The scout and smith close away from the hand resting on the belt.
import { Color, MathUtils } from 'three'
import { waistPin } from './insignia.mjs'
import { patch } from './cloth.mjs'

const { lerp } = MathUtils
const tau = 2 * Math.PI
const cuts = [
  // Closure, ground, facing, metal, closure angle, bias, depth, tail length.
  ['frog', 0x853341, 0xc66c58, 0xe3c395, -0.46, 0.023, 0.058, 0.3],
  ['slide', 0x43495b, 0x788497, 0xb7c3cd, 0.45, -0.011, 0.06, 0.24],
  ['toggle', 0x59634a, 0x97a16c, 0xd5bf83, -0.67, 0.031, 0.045, 0.31],
  ['knot', 0x65516e, 0xc7b3ce, 0xe3cce7, -0.53, -0.029, 0.056, 0.39],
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
          ? 0.023 * MathUtils.smoothstep(Math.abs(a), 0.57, 1.18) +
            0.023 * MathUtils.smoothstep(a, 0.22, 0.55) * (1 - MathUtils.smoothstep(a, 0.78, 1.32))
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
  waistPin(w, chest, tile, band, seat, metal)

  // The free tab grows from the fastening. Sample a quiet piece of each
  // pilot's existing printed cloth. All layers acquire the skirt's four bends.
  // The wardens' lower facings are fitted to the moving thigh. The scout
  // and seer retain their existing satchel webbing and long wrap.
  if (tile <= 3) return []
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
