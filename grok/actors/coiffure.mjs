// Swept sections grow from an offset part. Ribbons follow the surface normal
// around the skull so their width turns naturally from crown to cheek.
import * as T from 'three'
import { companyHair } from './company-hair.mjs'
import { joint } from './forge.mjs'

const cuts = {
  marshal: ['crop', 1],
  ironwright: ['wave', -1],
  watchtower: ['crop', -1],
  aegis: ['swept', -1],
  oathkeeper: ['braid', 1],
  pathfinder: ['plait', 1],
  runekeeper: ['plait', -1],
  glasswing: ['cascade', 1],
  astrolabe: ['swept', 1],
  augur: ['bun', -1],
  thorn: ['shag', -1],
  goldveil: ['braid', -1],
  herald: ['shag', 1],
}
const tau = Math.PI * 2
const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t).getHex()

export function coiffure(w, head, alias, base, light, length) {
  const [cut, hand] = cuts[alias]
  const loose = joint(head, 'tresses', 0, 0, -0.005)
  const dark = mix(base, 0x100e21, 0.51)
  const short = ['crop', 'wave', 'shag', 'swept'].includes(cut)
  const part = hand * (cut === 'cascade' ? 0.016 : 0.064)
  const curl = cut === 'wave' || cut === 'cascade' ? 0.043 : 0.016
  function ribbon(parent, path, width, color, glint = false) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
    function vertex(u, t, raised = 0) {
      const p = curve.getPoint(t)
      const radial = new T.Vector3(p.x, (p.y - 0.13) * 0.78, p.z + 0.012).normalize()
      const across = curve.getTangent(t).cross(radial).normalize()
      const radius = width * (0.25 + 0.82 * Math.sin(Math.PI * t) ** 0.62) * (1 - t ** 5)
      return p
        .addScaledVector(across, u * radius)
        .addScaledVector(radial, raised + radius * 0.41 * (1 - Math.abs(u + 0.12) ** 1.5))
        .toArray()
    }
    w.shell(
      parent,
      (u, t) => mix(color, light, (0.035 + 0.18 * Math.sin(Math.PI * t) ** 2) * (1 - u) ** 2),
      4,
      10,
      (u, t) => vertex(2 * u - 1, t),
      true,
    )
    if (glint)
      w.shell(
        parent,
        mix(color, light, 0.53),
        1,
        6,
        (u, t) =>
          vertex(-0.52 + 0.18 * t + u * 0.115 * Math.sin(Math.PI * t), 0.24 + t * 0.43, 0.0011),
        true,
      )
  }
  w.shell(
    head,
    dark,
    28,
    12,
    (u, t) => {
      const a = u * tau,
        lat = 0.012 + t * (1.18 + 0.81 * (1 - Math.cos(a)))
      return [
        0.214 * Math.sin(lat) * Math.sin(a),
        0.108 + 0.258 * Math.cos(lat),
        0.208 * Math.sin(lat) * Math.cos(a) - 0.008,
      ]
    },
    true,
  )
  if (companyHair(w, head, loose, alias, ribbon, base, dark)) {
    // Layer the nape for the travel camera. Leave the long curtain and
    // side ponytail free to swing, with shorter cuts tapering into the neck.
    if (alias !== 'runekeeper') {
      const cropped = alias === 'ironwright'
      for (let i = 0; i < 16; i++) {
        const a = 1.63 + i * 0.201,
          x = Math.sin(a),
          z = Math.cos(a),
          wave = Math.sin(i * 2.17),
          flick = cropped ? 0.008 : 0.026 + 0.019 * wave
        ribbon(
          cropped ? head : loose,
          [
            [0.022, 0.365, -0.045],
            [0.152 * x, 0.305, 0.147 * z - 0.016],
            [0.221 * x, 0.176, 0.219 * z - 0.018],
            [0.216 * x, 0.067, 0.224 * z - 0.022],
            [
              (0.141 + flick) * x + 0.019 * wave,
              (cropped ? -0.049 : -0.135) + 0.03 * wave,
              (0.163 + flick) * z - 0.03,
            ],
          ],
          cropped ? 0.031 : 0.042,
          i % 3 ? base : dark,
          i % 4 === 1,
        )
      }
    }
    return
  }
  // Overlapping sections spiral away from the part; irregular lengths break the contour.
  for (let i = 0; i < 22; i++) {
    const a = 0.97 + ((tau - 1.94) * i) / 21,
      sx = Math.sin(a),
      sz = Math.cos(a)
    const wave = Math.sin(2.36 * i),
      fall = short ? 0.13 + 0.075 * wave : cut === 'bun' ? 0.12 : length * (0.6 + 0.22 * wave)
    const flick = (short ? 0.05 : 0.027) * Math.sin(i * 1.79)
    ribbon(
      loose,
      [
        [part * 0.6, 0.35, -0.012],
        [0.135 * Math.sin(a - 0.33 * hand), 0.31, 0.137 * Math.cos(a - 0.33 * hand)],
        [0.195 * sx, 0.196, 0.175 * sz],
        [0.199 * sx + curl * wave, 0.072, 0.179 * sz],
        [(0.204 + flick) * sx + 0.024 * hand, -fall, 0.195 * sz - 0.018],
      ],
      0.041 + 0.007 * wave,
      i % 3 ? base : dark,
      i % 4 === 0,
    )
  }
  // Design the fringe from crown to individual tips; the inner sections cross
  // the brow while the outer sections open a window around each eye.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const f = i / 5,
        wide = side === -hand,
        lift = cut === 'crop' ? 0.034 : 0
      const tipX = side * (0.013 + 0.174 * f) + (wide ? -hand * 0.014 : hand * 0.028)
      const tipY =
        0.093 + 0.055 * Math.sin(Math.PI * f) - 0.063 * f + lift + 0.035 * Math.sin(i * 2.1 + hand)
      const tipZ = 0.202 - 0.082 * f * f
      ribbon(
        head,
        [
          [part, 0.35, -0.05 + 0.023 * i],
          [part * (0.72 - f * 0.32) + side * 0.062 * f, 0.353 - 0.022 * f, 0.043 + 0.027 * f],
          [side * (0.019 + 0.122 * f) + part * 0.49, 0.302 - 0.021 * f, 0.145 - 0.021 * f],
          [tipX + side * (wide ? 0.031 : 0.018), 0.211, 0.199 - 0.069 * f * f],
          [tipX, tipY, tipZ],
        ],
        0.027 + (wide ? 0.017 : 0.009),
        i % 3 === 0 ? dark : base,
        i % 2 === 0,
      )
    }
    // The temple layer doubles back over the ear; a second finer section
    // peels away below it, leaving a break around the earring.
    for (let j = 0; j < 3; j++) {
      const f = j / 2,
        tip = short ? -0.009 - 0.043 * f : -0.083 - length * 0.22 * f
      ribbon(
        loose,
        [
          [part * 0.48, 0.35, -0.056],
          [side * (0.104 + 0.017 * f), 0.322, 0.093 - 0.026 * f],
          [side * (0.172 + 0.019 * f), 0.236, 0.125 - 0.049 * f],
          [side * (0.196 + 0.009 * f), 0.132, 0.102 - 0.065 * f],
          [side * (0.187 + 0.036 * f), 0.066, 0.098 - 0.056 * f],
          [side * (0.167 + 0.062 * f), tip, 0.132 - 0.07 * f],
        ],
        0.033 - 0.006 * f,
        j === 1 ? dark : base,
        j !== 1,
      )
    }
    // Short cuts lift into uneven swept points rather than hanging in curtains.
    if (short) {
      for (let j = 0; j < 4; j++) {
        const f = j / 3
        ribbon(
          head,
          [
            [part, 0.346, -0.052],
            [side * (0.098 + 0.016 * f), 0.324, 0.052 - 0.13 * f],
            [side * 0.175, 0.274 - 0.04 * f, 0.047 - 0.15 * f],
            [side * (0.218 + 0.024 * Math.sin(j)), 0.246 - 0.065 * f, 0.017 - 0.15 * f],
          ],
          0.025,
          base,
          j === 1,
        )
      }
    }
    // Whisker-thin detached wisps and kick-outs catch the rim light.
    for (let i = 0; i < 3; i++) {
      const y = 0.21 - i * 0.037,
        x = side * (0.17 + i * 0.005)
      ribbon(
        loose,
        [
          [x, y, 0.1],
          [x * 1.15, y - 0.055, 0.106],
          [x * 1.19 + side * curl, y - 0.14, 0.11 - i * 0.029],
          [x * 1.16 + side * 0.018, y - 0.21 - i * 0.019, 0.127 - i * 0.025],
        ],
        0.008 + i * 0.002,
        base,
        true,
      )
    }
  }
  if (cut === 'bun')
    w.gem(head, base, [-0.077, 0.245, -0.15], [0.131, 0.12, 0.113], null, 'textile')
  if (cut === 'braid' || cut === 'plait') {
    for (const side of cut === 'braid' ? [-1, 1] : [hand]) {
      for (let strand = 0; strand < 3; strand++) {
        const path = []
        for (let k = 0; k < 17; k++) {
          const t = k / 16,
            a = t * 11 + (strand * tau) / 3
          path.push([
            side * (0.165 + 0.04 * Math.sin(Math.PI * t) + 0.022 * Math.sin(a)),
            0.066 - t * length * 0.86,
            0.046 + 0.074 * t + 0.022 * Math.cos(a),
          ])
        }
        ribbon(loose, path, 0.023, strand === 1 ? dark : base, true)
      }
    }
  }
}
