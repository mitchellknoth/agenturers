// Belt fittings use the actual curved sash as a former. X and Y in the
// patterns below are millimetres in the chest frame, with Y up.
import { BufferGeometry, Float32BufferAttribute, Color, MathUtils } from 'three'

const { lerp } = MathUtils
const shadow = 0x261d2c
const dew = 0xfff5d6
const mix = (a, b, t) => new Color(a).lerp(new Color(b), t).getHex()
const pins = [
  // Mount, stone, leather and angle to the far keeper. Keep the same palette as the pilot's mantle.
  ['pinion', 0xad3140, 0x43242e, 0.29], // Marshal
  ['clamp', 0x5fb8d6, 0x26212c, 0.44], // Ironwright
  ['compass', 0xd6e35e, 0x383021, 0.59], // Pathfinder
  ['moon', 0xce89eb, 0x36283d, 0.93], // Runekeeper
  ['wings', 0x42dad7, 0x283342, 0.99], // Glasswing
  ['clamp', 0xe8ae6c, 0x292633, 0.68], // Watchtower
  ['guard', 0x91c69e, 0x203138, 0.74], // Aegis
  ['rose', 0xf63658, 0x2f192b, 0.66], // Thorn
  ['compass', 0x8ba7ff, 0x1b1b34, 0.83], // Astrolabe
  ['guard', 0xd18b67, 0x503432, 0.83], // Oathkeeper
  ['ears', 0x83ce81, 0x192c2c, 0.75], // Goldveil
  ['rose', 0xffadb1, 0x422431, 0.85], // Augur
  ['pinion', 0xfaa766, 0x352029, 0.73], // Herald
]

export function waistPin(w, chest, tile, band, seat, metal) {
  const [shape, stone, leather, stop] = pins[tile]
  const turn = Math.sign(seat)
  const gilt = mix(metal, dew, 0.38)
  const bronze = mix(shadow, metal, 0.27)
  const black = mix(shadow, leather, 0.54)
  const center = band(seat, 0.47)
  const lean = MathUtils.clamp(
    (band(seat + 0.06, 0.47)[1] - band(seat - 0.06, 0.47)[1]) / 0.0216,
    -0.19,
    0.19,
  )
  const at = (x, y, z) => {
    const a = seat + x / 180
    const p = band(a, 0.47, z * 0.001)
    p[1] = center[1] + (y + x * lean) * 0.001
    return p
  }

  // A narrow cross-belt threads through the fitting. Terminate at a
  // reinforced keeper before the far hand or the captain's coat facing.
  const run = Math.abs(seat) + stop
  const fine = shape === 'wings' || shape === 'rose'
  const strap = (u, t, rise = 0) => {
    const arc = Math.sin(Math.PI * u)
    const a = seat - turn * run * u
    const halfWidth = (fine ? 0.0065 : shape === 'clamp' ? 0.012 : 0.009) * (1 - 0.22 * u)
    const p = band(a, 0.47 + 0.1 * u + (fine ? 0.18 : -0.13) * arc, 0.0057 + rise)
    p[1] += (t * 2 - 1) * halfWidth
    return p
  }
  const hides = [black, leather, mix(leather, metal, 0.12), black]
  w.shell(chest, (_, t) => hides[Math.round(t * 3)], 14, 3, strap, true)
  w.shell(chest, metal, 14, 1, (u, t) => strap(u, 0.65 + 0.12 * t, 0.0007))
  function keeper(start, span, cap) {
    const colors = cap
      ? [shadow, leather, bronze, gilt, bronze, leather, shadow]
      : [bronze, gilt, metal, bronze]
    w.shell(
      chest,
      (u) => colors[Math.round((colors.length - 1) * u)],
      colors.length - 1,
      4,
      (u, v) => {
        const turn = Math.sin(Math.PI * u)
        const depth = (cap ? -0.006 : -0.001) + turn * (cap ? 0.01 : 0.004)
        return strap(start + span * u, -0.29 + 1.58 * v, depth - 0.002 * Math.abs(2 * v - 1) ** 3)
      },
    )
  }
  keeper(0.96, 0.08, true)
  if (tile !== 0) keeper(0.09 / run + 0.23, 0.059 / run, false)
  if (shape === 'clamp') keeper(0.62, 0.05, false)

  // A traced silhouette with a raised ridge. Outline, polished face and
  // recess share vertices so a bevel cannot detach as the torso twists.
  function mount(outline, depth, base = metal, peak = gilt, inner = 0.54) {
    const n = outline.length
    const x = outline.reduce((v, p) => v + p[0], 0) / n
    const y = outline.reduce((v, p) => v + p[1], 0) / n
    const colors = [shadow, mix(base, shadow, 0.55), peak, base]
    w.shell(
      chest,
      (u, v) => colors[Math.round(v * 3)],
      n,
      3,
      (u, v) => {
        const edge = outline[Math.round(u * n) % n]
        const i = Math.round(v * 3)
        const r = [1.12, 1, 0.89, inner][i]
        return at(lerp(x, edge[0], r), lerp(y, edge[1], r), depth + [0, 1.25, 3.5, 2.5][i])
      },
    )
  }
  // Cut one triangle per edge. Each facet gets a distinct normal and a
  // darker return so even a few pixels of stone read against the metal.
  const facets = [],
    colors = []
  function facet(points, height, low, high) {
    const n = points.length
    const x = points.reduce((v, p) => v + p[0], 0) / n
    const y = points.reduce((v, p) => v + p[1], 0) / n
    const palette = [high, mix(low, shadow, 0.53), low, mix(low, dew, 0.38)]
    const peak = at(x, y, height + 4)
    for (let i = 0; i < n; i++) {
      const p = points[i],
        q = points[(i + 1) % n]
      facets.push(...at(...p, height), ...at(...q, height), ...peak)
      const edge = new Color(palette[i % 4])
      colors.push(...edge.toArray(), ...edge.toArray(), ...new Color(low).toArray())
    }
  }
  const oval = (rx, ry, n = 16) =>
    Array.from({ length: n }, (_, i) => {
      const angle = (Math.PI * 2 * i) / n
      return [rx * Math.sin(angle), ry * Math.cos(angle)]
    })
  // Consecutive x,y stations along a closed outline.
  function outline(...xy) {
    const points = []
    for (let i = 0; i < xy.length; i += 2) points.push([xy[i], xy[i + 1]])
    return points
  }
  const rhombus = (x, y) => outline(0, y, x, 0, 0, -y, -x, 0)
  const flipped = (path, sign) => path.map(([x, y]) => [x * sign, y])
  let gem = rhombus(12, 16)
  if (shape === 'clamp') {
    mount(outline(-43, 18, 43, 18, 43, -18, -43, -18), 6, metal, gilt, 0.76)
    mount(outline(-21, 20, 14, 20, 21, 11, 21, -20, -15, -20, -21, -11), 8, bronze, metal, 0.32)
    gem = outline(-13, 7, 9, 7, 13, 3, 13, -7, -9, -7, -13, -3)
  } else if (shape === 'compass') {
    mount(oval(31, 29), 6, metal, gilt, 0.77)
    for (const s of [-1, 1]) {
      facet(outline(38 * s, 0, 0, 9 * s, 0, -9 * s), 10, bronze, gilt)
      facet(outline(0, 39 * s, -11 * s, 0, 11 * s, 0), 10, metal, dew)
    }
    gem = rhombus(9, 12)
  } else if (shape === 'moon') {
    // An open crescent, with a fine spire on the leading horn.
    const point = (u, t, offset) => {
      const a = 0.82 + u * 4.78
      const r = 33 - t * 14 * Math.sin(u * Math.PI)
      return at(-5 + r * Math.cos(a), r * Math.sin(a), 7 + offset)
    }
    w.shell(
      chest,
      (_, v) => [shadow, gilt, metal, bronze][Math.round(3 * v)],
      22,
      3,
      (u, t) => point(u, t, Math.sin(Math.PI * t) * 3),
    )
    mount(outline(10, 28, 28, 1, 11, -29, -6, 1), 8, metal, dew, 0.65)
    gem = outline(10, 17, 21, 1, 11, -19, 0, 1)
  } else if (shape === 'rose') {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      const c = Math.cos(a),
        s = Math.sin(a)
      mount(
        outline(0, 3, -12, 18, -6, 29, 7, 32, 11, 21).map(([x, y]) => [
          c * x + s * y,
          c * y - s * x,
        ]),
        6,
        stone,
        metal,
        0.24,
      )
    }
    gem = oval(11, 11, 8)
  } else if (shape === 'guard') {
    mount(outline(-32, 19, 0, 29, 32, 19, 24, -11, 0, -34, -24, -11), 6, metal, gilt, 0.58)
    mount(outline(-19, 16, 0, 20, 19, 16, 16, -6, 0, -25, -16, -6), 8, black, bronze, 0.15)
    gem = rhombus(8, 16)
  } else {
    for (const s of [-1, 1]) {
      if (shape === 'pinion') {
        facet(flipped(outline(10, 8, 52, 24, 39, 5, 10, -4), s), 7, metal, gilt)
        facet(flipped(outline(7, -3, 37, 0, 21, -13, 8, -15), s), 7, bronze, metal)
      } else if (shape === 'ears') {
        for (let j = 0; j < 3; j++) {
          const x = 9 + j * 12,
            y = j * 10 - 14
          facet(flipped(outline(x, y, x + 5, y + 20, x + 12, y + 12), s), 7, metal, gilt)
          facet(flipped(outline(x, y, x + 19, y + 6, x + 15, y - 3), s), 7, bronze, metal)
        }
      } else {
        mount(flipped(outline(5, 0, 21, 22, 45, 28, 38, 8, 19, -6), s), 6, metal, dew, 0.63)
        facet(flipped(outline(8, 0, 29, -12, 18, -25), s), 8, metal, gilt)
      }
    }
    mount(rhombus(19, 27), 8)
  }
  facet(gem, 12, stone, dew)
  const cut = new BufferGeometry()
  cut.setAttribute('position', new Float32BufferAttribute(facets, 3))
  cut.setAttribute('color', new Float32BufferAttribute(colors, 3))
  cut.computeVertexNormals()
  w.add(chest, cut, metal, [0, 0, 0], [1, 1, 1])
}
