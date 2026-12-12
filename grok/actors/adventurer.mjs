import * as T from 'three'
import { forge, joint } from './forge.mjs'
import { livery } from './livery.mjs'
import { portrait } from './portrait.mjs'

const tau = Math.PI * 2
const pearl = 0xf0dfbe
function blend(a, b, t) {
  return new T.Color(a).lerp(new T.Color(b), t).getHex()
}
function tailored(w, bone, ink, rings) {
  w.shell(
    bone,
    ink,
    20,
    rings.length - 1,
    (u, v) => {
      const [y, x, z, shift = 0] = rings[Math.round(v * (rings.length - 1))]
      return [x * Math.sin(u * tau), y, z * Math.cos(u * tau) + shift]
    },
    true,
  )
}

export function buildAdventurer(kind, design, alias, palette, equip) {
  const w = forge({ metalness: 0.25, roughness: 0.46, illustrated: true })
  const model = new T.Group(),
    body = joint(model, 'body'),
    chest = joint(body, 'chest', 0, 1.04, 0)
  const head = joint(chest, 'head', 0, 0.81, 0),
    mantle = joint(chest, 'mantle', 0, 0.6, -0.105)
  const [ink, steel, gold, cloth, glow] = palette
  const lining = blend(cloth, pearl, 0.21),
    leather = blend(ink, 0x784d41, 0.36)
  const skin = portrait(w, head, kind, design ? alias?.trim().toLowerCase() : null, glow)
  const seer = kind === 'seer',
    scout = kind === 'ranger'
  w.rod(chest, skin, [0, 0.6, 0], [0, 0.79, 0.004], 0.086, 0.084, 'textile', 16)
  tailored(w, chest, blend(ink, cloth, 0.41), [
    [-0.16, 0.185, 0.145],
    [-0.03, 0.207, 0.155],
    [0.17, 0.168, 0.134],
    [0.32, 0.193, 0.145],
    [0.49, 0.259, 0.168],
    [0.59, 0.246, 0.132],
    [0.63, 0.108, 0.095],
  ])
  // High collar and folded lapels, with the contrasting lining visible at the neck.
  tailored(w, chest, lining, [
    [0.56, 0.155, 0.133],
    [0.64, 0.112, 0.107],
    [0.69, 0.108, 0.103],
  ])
  for (const s of [-1, 1]) {
    w.plate(
      chest,
      pearl,
      [
        [s * 0.115, 0.645],
        [s * 0.228, 0.56],
        [s * 0.142, 0.39],
        [s * 0.042, 0.27],
        [s * 0.074, 0.49],
      ],
      0.144,
      0.026,
      'textile',
    )
    w.rod(chest, gold, [s * 0.19, 0.54, 0.168], [s * 0.055, 0.3, 0.176], 0.009, 0.005)
  }
  tailored(w, chest, leather, [
    [0.085, 0.185, 0.151],
    [0.16, 0.18, 0.148],
  ])
  w.gem(chest, gold, [0.052, 0.127, 0.154], [0.054, 0.044, 0.017])
  w.gem(chest, glow, [0.052, 0.127, 0.171], [0.024, 0.03, 0.012], null, true)
  for (let i = 0; i < 3; i++)
    w.gem(chest, gold, [0.016, 0.225 + i * 0.079, 0.15 + i * 0.008], [0.014, 0.014, 0.009])
  // An open travelling coat, split at the legs and cut on the bias.
  const length = seer ? 1.09 : scout ? 0.68 : 0.86
  for (const s of [-1, 1]) {
    const fabric = (u, t, inset = 0) => {
      const a = s * (0.63 + u * 2.43),
        hem = length * (0.65 + 0.36 * Math.sin(u * Math.PI)) + 0.12 * s * u
      const pleat = 0.033 * Math.sin(u * 23 + 0.9 * t) * t
      const width = 0.22 + 0.115 * t + pleat
      return [
        Math.sin(a) * (width + inset),
        0.02 - t * hem + 0.045 * Math.sin(3 * u) * t,
        Math.cos(a) * (0.155 + 0.108 * t + inset + pleat) - 0.03 * t,
      ]
    }
    w.flexShell(chest, s === 1 ? cloth : lining, 30, 9, (u, t) => fabric(u, t), true)
    w.flexShell(chest, gold, 30, 1, (u, t) => fabric(u, 0.91 + 0.024 * t, 0.003))
    w.flexShell(chest, ink, 30, 1, (u, t) => fabric(u, 0.955 + 0.045 * t, 0.002), true)
  }
  for (let side of [-1, 1]) {
    const hip = joint(body, 'hip' + side, side * 0.143, 0.99, 0),
      knee = joint(hip, 'knee' + side, 0, -0.45, 0.015)
    const ankle = joint(knee, 'ankle' + side, 0, -0.438, 0)
    tailored(w, hip, ink, [
      [0.04, 0.112, 0.12],
      [-0.12, 0.124, 0.126],
      [-0.26, 0.099, 0.111],
      [-0.44, 0.083, 0.091],
    ])
    tailored(w, knee, leather, [
      [0.04, 0.095, 0.101],
      [-0.1, 0.099, 0.107],
      [-0.18, 0.105, 0.106],
      [-0.34, 0.073, 0.085],
      [-0.43, 0.068, 0.074],
    ])
    tailored(w, knee, lining, [
      [-0.035, 0.103, 0.106],
      [-0.087, 0.102, 0.108],
    ])
    w.rod(knee, gold, [side * 0.055, -0.069, 0.089], [side * 0.032, -0.33, 0.082], 0.008, 0.004)
    w.gem(ankle, leather, [0, -0.028, 0.065], [0.09, 0.087, 0.169], null, 'textile')
    w.gem(ankle, ink, [0, -0.085, 0.078], [0.095, 0.028, 0.173], null, 'textile')
    const arm = joint(chest, 'arm' + side, side * 0.266, 0.565, 0),
      hand = joint(arm, 'hand' + side, 0, -0.35, 0.027)
    tailored(w, arm, blend(ink, cloth, 0.55), [
      [0.05, 0.074, 0.082],
      [-0.015, 0.111, 0.116],
      [-0.104, 0.108, 0.099],
      [-0.22, 0.081, 0.083],
      [-0.344, 0.064, 0.067],
    ])
    const flared = seer ? 0.115 : 0.079
    tailored(w, hand, lining, [
      [0.025, 0.067, 0.07],
      [-0.088, 0.078, 0.083],
      [-0.207, flared, flared],
    ])
    tailored(w, hand, gold, [
      [-0.181, flared + 0.003, flared + 0.003],
      [-0.194, flared + 0.004, flared + 0.004],
    ])
    w.gem(hand, skin, [0, -0.239, 0.024], [0.059, 0.085, 0.051], null, 'textile')
    w.gem(
      hand,
      skin,
      [-side * 0.044, -0.228, 0.052],
      [0.027, 0.049, 0.027],
      [0, 0, -side * 0.35],
      'textile',
    )
    if (!seer && side === -1) w.gem(arm, steel, [side * 0.012, 0.01, 0], [0.13, 0.091, 0.123])
    const grip = joint(hand, 'grip' + side, 0, -0.246, 0.042)
    equip(w, grip, kind, side, design, palette)
  }
  // A folded shoulder scarf streams behind the rig, framing the back sigil.
  for (let j = 0; j < 2; j++) {
    const s = j ? 1 : -1,
      tail = (u, t, edge = 0) => {
        const width = (scout ? 0.108 : 0.147) * (1 - 0.32 * t)
        return [
          s * (0.105 + (j ? 0.22 : 0.14) * t + 0.067 * Math.sin(t * 4)) + (u - 0.5) * 2 * width,
          -0.035 -
            t * (seer ? 1.1 : scout ? 0.82 : 0.95) * (j ? 1.13 : 0.85) +
            t * t * (u - 0.5) * s * 0.19,
          -0.087 - 0.18 * Math.sin(t * 1.9) - 0.046 * Math.sin(u * Math.PI) + edge,
        ]
      }
    w.flexShell(mantle, j ? lining : cloth, 6, 12, (u, t) => tail(u, t), true)
    w.flexShell(mantle, gold, 1, 12, (u, t) => tail(0.16 + u * 0.047, t, -0.003))
  }
  w.gem(chest, gold, [-0.209, 0.545, 0.117], [0.052, 0.052, 0.027])
  w.gem(chest, glow, [-0.209, 0.545, 0.144], [0.025, 0.029, 0.011], null, true)
  livery(w, { kind, chest, mantle, ink, cloth, lining, gold, glow, pearl, leather })
  if (design)
    design.dress({
      ...w,
      head: joint(head, '', 0, 0.087, -0.045),
      chest,
      mantle,
      left: chest.getObjectByName('grip-1'),
      right: chest.getObjectByName('grip1'),
      iron: ink,
      steel,
      trim: gold,
      cloth,
      rune: glow,
    })
  w.finish()
  return model
}
