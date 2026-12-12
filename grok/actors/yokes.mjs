// Each swept piece is cut around the fitted jacket. The angular interval
// determines where the cloth turns over a shoulder and onto the back.
import { Color, MathUtils } from 'three'

const { lerp } = MathUtils
const pi = Math.PI
export function fittedYoke(w, chest, tile, wrap) {
  function panel(start, end, cut, ground, light, binding, turnback) {
    const base = new Color(ground),
      facing = new Color(light),
      paint = new Color()
    const sections = 20
    function point(u, t, lift = 0) {
      const [top, hem, twist, fold] = cut(u)
      const a = lerp(start, end, u) + twist * t
      const turn = Math.sin(pi * t)
      return wrap(a, lerp(top, hem, t), 0.004 + fold * turn + lift)
    }
    w.shell(
      chest,
      (u, t) => {
        const roll = Math.sin(pi * t) ** 2
        return paint
          .copy(base)
          .lerp(facing, 0.1 + 0.65 * roll * (0.65 + 0.35 * Math.sin(pi * u)))
          .getHex()
      },
      sections,
      6,
      (u, t) => point(u, t),
      true,
    )
    // A turned facing changes both depth and material. Its width follows
    // the cut, tapering into the seam at each end.
    if (turnback) {
      const fold = (u, t, lift = 0) => {
        const span = turnback(u)
        return point(u, 1 - span * (1 - t), 0.001 + 0.003 * Math.sin(pi * t) + lift)
      }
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
      )
      w.shell(chest, binding, sections, 1, (u, t) => fold(u, t * 0.08, 0.0008))
    }
    w.shell(chest, binding, sections, 1, (u, t) => point(u, 0.94 + 0.06 * t, 0.0009))
    w.shell(chest, ground, sections, 1, (u, t) => point(u, 1, -0.006 * t), true)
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
          0.543 - 0.131 * shoulder ** 2 - 0.042 * Math.sin(pi * u * 0.84) + 0.016 * Math.sin(2 * pi * u),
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
            0.513 - (side > 0 ? 0.224 : 0.116) * fall,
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
            0.456 + 0.099 * Math.sin(pi * u * 0.8),
            0.419 + 0.054 * wing - 0.067 * scallop,
            side * 0.28 * wing,
            0.008 + 0.008 * scallop,
          ]
        },
        0x385769,
        0x94c9ca,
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
            0.536 + 0.022 * Math.sin(pi * u),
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
}
