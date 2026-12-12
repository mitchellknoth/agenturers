// Each swept piece is cut around the fitted jacket. The angular interval
// determines where the cloth turns over a shoulder and onto the back.
import { Color, MathUtils } from 'three'

const { lerp } = MathUtils
const pi = Math.PI
export function fittedYoke(w, chest, tile, wrap) {
  const cloth = []
  function panel(start, end, cut, ground, light, binding, turnback) {
    const base = new Color(ground),
      facing = new Color(light),
      paint = new Color()
    const sections = tile === 4 ? 26 : 20
    // Concentrate rows at the shoulder of Goldveil’s long lapel.
    // A straight chord cuts through the lining on this tight bend.
    const across = tile === 10 && start < 0 ? 10 : 6
    const section = (v) => (across === 10 ? v * (0.43 + 0.57 * v) : v)
    // A diagonal pressure crease leads from the shoulder into the fold.
    const crease = (u, t) => t - (0.25 + 0.45 * u + 0.09 * Math.sin(pi * u))
    function point(u, t, lift = 0) {
      const [top, hem, twist, fold] = cut(u)
      const a = lerp(start, end, u) + twist * t
      const turn = Math.sin(pi * t)
      const ridge = Math.exp(-55 * crease(u, t) ** 2)
      const seat = tile === 3 ? 0.0055 * MathUtils.smoothstep(t, 0.72, 1) : 0
      const drape = tile === 10 ? MathUtils.smoothstep(t, 0.12, 0.49) : 1
      const p = wrap(
        a,
        lerp(top, hem, t),
        0.004 + (fold + 0.004 * ridge) * turn * drape - seat + lift,
      )
      // Radial ease alone misses the nearly horizontal top of the stole.
      // Lift over the shoulder and taper back to the collar and brooch.
      if (tile !== 2) {
        const crown = Math.exp(-(((p[1] - 0.525) / 0.024) ** 2))
        p[1] +=
          (tile === 3 ? 0.0055 : tile === 4 ? 0.0065 : 0.0045 * MathUtils.smoothstep(t, 0, 0.15)) *
          crown *
          MathUtils.smoothstep(Math.abs(p[0]), 0.028, 0.093)
      }
      return p
    }
    cloth.push(
      w.shell(
        chest,
        (u, t) => {
          const line = crease(u, t)
          const roll = Math.exp(-24 * (line + 0.115) ** 2)
          const shade = Math.exp(-49 * (line - 0.095) ** 2)
          return paint
            .copy(base)
            .lerp(facing, 0.1 + 0.67 * roll)
            .multiplyScalar(1 - 0.35 * shade)
            .getHex()
        },
        sections,
        across,
        (u, t) => point(u, section(t)),
        true,
      ),
    )
    if (tile !== 2) {
      w.shell(
        chest,
        ground,
        sections,
        1,
        (u, t) => {
          const [x, y, z] = point(u, 0, -0.007 * t)
          return [x, y - 0.008 * t, z]
        },
        true,
      )
    }
    // A silver border follows the folded edge of the wing.
    if (tile === 4) {
      const band = (u, t, d = 0) => point(u, 0.018 + 0.122 * t, 0.0008 + d)
      w.shell(chest, 0x244659, sections, 2, (u, t) => band(u, t), true)
      w.shell(chest, binding, sections, 1, (u, t) => band(u, t * 0.3, 0.001))
    }
    // A turned facing changes both depth and material. Its width follows
    // the cut, tapering into the seam at each end.
    if (turnback) {
      const fold = (u, t, lift = 0) => {
        const span = turnback(u)
        return point(u, 1 - span * (1 - t), 0.001 + 0.003 * Math.sin(pi * t) + lift)
      }
      cloth.push(
        w.shell(
          chest,
          (u, t) =>
            paint
              .copy(facing)
              .lerp(base, 0.18 + 0.48 * t)
              .getHex(),
          sections,
          3,
          (u, t) => fold(u, t),
          true,
        ),
      )
      w.shell(chest, binding, sections, 1, (u, t) => fold(u, t * 0.08, 0.0008))
    }
    w.shell(chest, binding, sections, 1, (u, t) => point(u, 0.94 + 0.06 * t, 0.0009))
    w.shell(chest, ground, sections, 1, (u, t) => point(u, 1, -0.006 * t), true)
    // Fold each open cut edge back into the jacket. The rear stole and
    // revers share a seam at pi and only need the front return.
    const ends = tile === 3 || tile === 10 ? [0] : [0, 1]
    for (const end of ends)
      w.shell(
        chest,
        ground,
        1,
        across,
        (u, t) => point(end, section(t), -u * (0.006 + 0.019 * Math.sin(pi * section(t)))),
        true,
      )
  }
  if (tile === 2) {
    // Fold a single waxed storm cape across the covered shoulder. The
    // sweep catches under the field toggle, leaving the bow arm free.
    panel(
      -3.8,
      0.28,
      (u) => {
        const shoulder = Math.sin(pi * u)
        return [
          0.551 + 0.009 * shoulder,
          0.543 -
            0.131 * shoulder ** 2 -
            0.042 * Math.sin(pi * u * 0.84) +
            0.016 * Math.sin(2 * pi * u),
          -0.21 * shoulder,
          0.012 * shoulder,
        ]
      },
      0x444e38,
      0x97a477,
      0xd0bb83,
      (u) => 0.29 * Math.sin(pi * u),
    )
  } else if (tile === 3) {
    // The two ends of a pleated stole fall at unequal lengths. Both
    // climb back over the shoulder to a continuous, shallow back yoke.
    for (const side of [-1, 1]) {
      panel(
        side * 0.38,
        side * pi,
        (u) => {
          const fall = Math.exp(-36 * (u - 0.18) ** 2)
          return [
            0.55 + 0.006 * Math.sin(pi * u),
            0.513 - (side > 0 ? 0.202 : 0.116) * fall,
            side * (0.16 - (side > 0 ? 0.73 : 0.3) * fall),
            0.008 + 0.005 * fall,
          ]
        },
        side > 0 ? 0xc5afbe : 0x49394f,
        side > 0 ? 0xf2e4da : 0x987fa0,
        0xc8b4c9,
        (u) => 0.34 * Math.exp(-19 * (u - 0.21) ** 2),
      )
    }
  } else if (tile === 4) {
    // Two scalloped wing covers grow from the sternum. Their deep tips
    // and rolled silver lip read as cloth at a distance.
    for (const side of [-1, 1]) {
      panel(
        side * 0.03,
        side * 2.85,
        (u) => {
          const wing = Math.sin(pi * u)
          const scallop = Math.sin(2 * pi * u) ** 2
          return [
            0.451 + 0.086 * Math.sin(pi * u),
            0.419 + 0.054 * wing - 0.067 * scallop,
            side * 0.28 * wing,
            0.008 + 0.008 * scallop,
          ]
        },
        0x324c66,
        0x79bdbb,
        0xc4dfe1,
        (u) => 0.46 * Math.sin(pi * u) ** 2,
      )
    }
  } else if (tile === 10) {
    // Broad folded revers close to an offset point. A narrow lapel
    // frames the opposite side, leaving a deep V of the printed coat.
    for (const side of [-1, 1]) {
      panel(
        side * 0.18,
        side * 2.9,
        (u) => {
          const leaf = Math.exp(-35 * (u - 0.23) ** 2)
          return [
            0.536 + 0.012 * Math.sin(pi * u),
            0.488 - (side < 0 ? 0.199 : 0.083) * leaf,
            -0.43 * leaf,
            0.008 + 0.004 * leaf,
          ]
        },
        side < 0 ? 0x39443b : 0x233e38,
        side < 0 ? 0xc9ae77 : 0x719887,
        0xb99b64,
        (u) => 0.54 * Math.exp(-20 * (u - 0.24) ** 2),
      )
    }
  }
  return cloth
}
