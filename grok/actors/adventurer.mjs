import * as T from 'three'
import { bakeFringe } from './face-paint.mjs'
import { forge, joint } from './forge.mjs'
import { livery } from './livery.mjs'
import { portrait } from './portrait.mjs'

const tau = Math.PI * 2
const dark = 0x222130
const ivory = 0xf6ecdd
// Each ring is [height, half width, half depth, sagittal offset].
function section(w, bone, color, rings) {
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
  )
}

function legs(w, body, side, gold, ink, slim) {
  const hip = joint(body, 'hip' + side, side * (slim ? 0.086 : 0.095), 0.99, 0)
  const knee = joint(hip, 'knee' + side, 0, -0.45, 0.015)
  const ankle = joint(knee, 'ankle' + side, 0, -0.438, 0)
  const high = slim ? 0x453c50 : ink
  section(w, hip, high, [
    [0.066, 0.068, 0.081],
    [0.005, 0.096, 0.106],
    [-0.088, 0.095, 0.1],
    [-0.21, 0.082, 0.086],
    [-0.345, 0.057, 0.062],
    [-0.437, 0.048, 0.052, 0.01],
    [-0.477, 0.043, 0.038, 0.01],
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
  for (const y of [-0.052, -0.073])
    section(w, knee, ink, [
      [y, 0.065, 0.066, -0.009],
      [y - 0.011, 0.065, 0.066, -0.009],
    ])
  w.rod(knee, gold, [side * 0.042, -0.072, 0.042], [side * 0.019, -0.32, 0.033], 0.005, 0.002)
  section(w, ankle, dark, [
    [0.069, 0.039, 0.042],
    [0.012, 0.045, 0.055],
    [-0.039, 0.049, 0.1, 0.046],
    [-0.084, 0.052, 0.13, 0.071],
    [-0.101, 0.054, 0.132, 0.071],
  ])
  section(w, ankle, ink, [
    [-0.096, 0.055, 0.134, 0.071],
    [-0.115, 0.055, 0.134, 0.071],
  ])
  w.rod(ankle, gold, [-0.042, -0.038, 0.098], [0.042, -0.038, 0.098], 0.006)
}

function sleeve(w, arm, hand, side, skin, style) {
  const { slim, artist, scout, cloth, gold, ink, accent, order } = style
  const bare = slim && (artist || (scout && side === 1) || order === 4)
  const silk = artist ? (side === 1 ? ivory : cloth) : side === 1 && !slim ? ink : accent
  const shoulder = slim ? 0.049 : 0.062
  section(
    w,
    arm,
    (u, v) =>
      new T.Color(bare ? skin : silk)
        .multiplyScalar(0.81 + 0.18 * Math.cos(u * tau) + 0.17 * Math.sin(v * Math.PI))
        .getHex(),
    [
      [0.052, 0.007, 0.011],
      [0.047, shoulder * 0.44, shoulder * 0.55],
      [0.036, shoulder * 0.78, shoulder * 0.84],
      [0.019, shoulder * 0.98, shoulder * 1.03],
      [-0.014, shoulder * 1.04, shoulder * 1.08],
      [-0.058, shoulder, shoulder * 1.06],
      [-0.144, shoulder * 0.9, shoulder],
      [-0.238, 0.039, 0.045],
      [-0.304, 0.035, 0.04],
      [-0.335, 0.025, 0.023],
    ],
  )
  if (artist || order === 1) {
    const bell = artist ? 0.056 : 0.085
    const low = artist ? -0.224 : -0.166
    const high = artist ? -0.194 : -0.021
    const cap = (u, t, edge = 0) => {
      const a = tau * u,
        r = bell * (0.92 + 0.08 * t) + edge
      return [Math.sin(a) * r, high + (low - high) * t - 0.015 * Math.sin(a), r * Math.cos(a)]
    }
    w.shell(arm, artist ? gold : accent, 18, 5, (u, t) => cap(u, t), !artist)
    for (const row of [0.14, 0.76])
      w.shell(arm, artist ? ink : gold, 18, 1, (u, t) => cap(u, row + 0.064 * t, 0.001))
    w.gem(arm, gold, [0.031 * side, low + 0.014, bell * 0.88], [0.009, 0.013, 0.007])
  }
  const cuff = bare ? -0.139 : -0.075
  const r = shoulder * (bare ? 1 : 1.08)
  section(w, arm, ink, [
    [cuff, r, r + 0.008],
    [cuff - 0.045, r * 0.94, r + 0.003],
  ])
  section(w, arm, gold, [
    [cuff - 0.006, r + 0.002, r + 0.009],
    [cuff - 0.012, r + 0.002, r + 0.009],
  ])
  if (!bare) {
    for (const i of [0, 1, 2])
      w.rod(
        arm,
        i === 2 ? gold : cloth,
        [-0.027, -0.119 - i * 0.025, r * 0.83],
        [0.027, -0.099 - i * 0.025, r * 0.88],
        0.004,
      )
  }
  const flare = artist ? (side === 1 ? 0.095 : 0.055) : scout ? 0.042 : 0.056
  section(w, hand, silk, [
    [0.035, 0.035, 0.041],
    [0, 0.041, 0.046],
    [-0.071, 0.05, 0.051],
    [-0.14, flare * 0.92, flare * 0.92],
    [-0.213, flare, flare],
  ])
  section(w, hand, ink, [
    [-0.191, flare + 0.002, flare + 0.002],
    [-0.221, flare + 0.003, flare + 0.003],
  ])
  section(w, hand, gold, [
    [-0.191, flare + 0.004, flare + 0.004],
    [-0.197, flare + 0.004, flare + 0.004],
  ])
  w.rod(hand, gold, [side * 0.021, -0.04, 0.045], [side * 0.025, -0.198, flare], 0.0025, 0.004)
  w.gem(hand, gold, [side * 0.025, -0.174, flare], [0.011, 0.016, 0.006])
  section(w, hand, dark, [
    [-0.17, 0.031, 0.036],
    [-0.247, 0.032, 0.032],
    [-0.273, 0.038, 0.028],
    [-0.313, 0.034, 0.023, 0.005],
  ])
  // Glove silhouette with separate tapered fingers.
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 0.016
    const length = [0.059, 0.069, 0.064, 0.05][j]
    const tip = [x * 1.2, -0.305 - length, 0.024]
    w.rod(hand, slim ? skin : dark, [x, -0.305, 0.004], tip, 0.009, 0.006, 'textile')
  }
  w.rod(
    hand,
    dark,
    [-side * 0.023, -0.265, 0.012],
    [-side * 0.043, -0.317, 0.039],
    0.016,
    0.009,
    'textile',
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
  const head = joint(chest, 'head', 0, slim ? 0.73 : 0.756, 0.013)
  const mantle = joint(chest, 'mantle', 0, 0.509, -0.105)
  head.scale.setScalar(slim ? 0.514 : 0.529)
  const [base, , gold, cloth, glow] = palette
  const ink = new T.Color(base).lerp(new T.Color(0x110f1f), 0.52).getHex()
  const accent =
    [
      0x9c273c, 0x3c4757, 0x536253, 0x695793, 0xdaf5f1, 0x345379, 0x3b766e, 0x952d50, 0x2c5a87,
      0xf2e6da, 0xdaab65, 0x7f374f, 0xa53640,
    ][order] ?? cloth
  const skin = portrait(w, head, kind, key, glow)
  section(w, chest, skin, [
    [0.506, 0.102, 0.079],
    [0.572, 0.059, 0.055],
    [0.641, 0.048, 0.05],
    [0.757, 0.059, 0.06, 0.01],
  ])
  const style = { skin, slim, artist, scout, order, ink, gold, cloth, glow, accent }
  livery(w, chest, mantle, style)
  const hands = []
  for (const side of [-1, 1]) {
    legs(w, body, side, gold, ink, slim)
    const arm = joint(chest, 'arm' + side, side * (slim ? 0.173 : 0.205), slim ? 0.492 : 0.523, 0)
    const hand = joint(arm, 'hand' + side, 0, -0.309, 0.008)
    sleeve(w, arm, hand, side, skin, style)
    const grip = joint(hand, 'grip' + side, 0, -0.31, 0.036)
    grip.scale.setScalar(0.76)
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
  w.finish()
  bakeFringe(head)
  return model
}
