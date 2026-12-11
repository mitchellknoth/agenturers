import * as T from 'three'
import { forge, joint } from './forge.mjs'

const sides = [-1, 1]
const tau = Math.PI * 2
function rim(f, frame, color, path, z, gauge) {
  for (let i = 0; i < path.length; i++) {
    const a = path[i],
      b = path[(i + 1) % path.length]
    f.rod(frame, color, [...a, z], [...b, z], gauge, gauge, false, 5)
  }
}
function jewel(f, frame, color, position, size, tilt = 0, lit = false) {
  f.add(frame, new T.OctahedronGeometry(), color, position, size, [0, 0, tilt], lit)
}
// Each tongue is a double-curved sheet with a rounded spine, pinched at both tips.
function flame(f, frame, color, x, y, z, width, height, lean) {
  f.shell(frame, color, 4, 12, (u, v) => {
    const w = Math.pow(Math.sin(Math.PI * v), 0.68) * (1 - 0.44 * v)
    const spine = lean * v * v + width * 0.35 * Math.sin(tau * v)
    return [x + spine + (2 * u - 1) * width * w, y + height * v, z + 0.036 * w * (1 - (2 * u - 1) ** 2)]
  })
}
function ember(f, frame, motif, metal) {
  const bronze = 0xad5d36,
    coal = 0x402229
  const bowl = [
    [-0.27, -0.025],
    [-0.19, -0.175],
    [0, -0.28],
    [0.19, -0.175],
    [0.27, -0.025],
  ]
  f.plate(frame, coal, bowl, 0.012, 0.075)
  rim(f, frame, bronze, bowl, 0.036, 0.021)
  for (const s of sides) {
    // Raised chasing on the brazier converges into a central garnet.
    f.rod(frame, metal, [0, -0.247, 0.063], [s * 0.123, -0.182, 0.083], 0.009, 0.007)
    f.rod(frame, metal, [s * 0.123, -0.182, 0.083], [s * 0.198, -0.091, 0.07], 0.007, 0.004)
    const horn = [
      [s * 0.08, -0.17],
      [s * 0.22, -0.11],
      [s * 0.33, 0.16],
      [s * 0.31, -0.095],
      [s * 0.16, -0.24],
    ]
    f.plate(frame, metal, horn, 0.012, 0.04)
    f.rod(frame, bronze, [s * 0.18, -0.19, 0.08], [s * 0.27, -0.01, 0.08], 0.018, 0.01)
    for (let i = 0; i < 3; i++)
      jewel(
        f,
        frame,
        0xffb649,
        [s * (0.053 + i * 0.049), -0.135 + 0.019 * i, 0.092],
        [0.018, 0.036, 0.012],
        -s * 0.25,
        true,
      )
  }
  jewel(f, frame, 0xff8855, [0, -0.225, 0.087], [0.029, 0.042, 0.017], 0, true)
  for (const [x, h, w, lean, c, z] of [
    [-0.14, 0.34, 0.089, -0.065, 0xe96835, 0.065],
    [0.1, 0.45, 0.098, 0.09, 0xe45b36, 0.07],
    [-0.035, 0.51, 0.12, 0.076, 0xff9b32, 0.086],
  ]) {
    flame(f, motif, c, x, -0.075, z, w, h, lean)
  }
  f.plate(
    motif,
    0xffde78,
    [
      [-0.07, -0.065],
      [-0.1, 0.045],
      [-0.01, 0.18],
      [0.025, 0.3],
      [0.088, 0.12],
      [0.07, -0.01],
    ],
    0.142,
    0.018,
    true,
  )
  for (const [x, y, r] of [
    [-0.18, 0.33, 0.019],
    [0.16, 0.43, 0.016],
    [-0.052, 0.49, 0.012],
  ])
    jewel(f, motif, 0xffdb76, [x, y, 0.1], [r, r * 1.8, r], -0.32, true)
}
function stone(f, frame, motif, metal) {
  const basalt = 0x222c51,
    lapis = 0x475cb5,
    rimstone = 0x98b4d5
  const kite = [
    [-0.27, 0.14],
    [-0.17, 0.27],
    [0, 0.31],
    [0.17, 0.27],
    [0.27, 0.14],
    [0.245, -0.07],
    [0, -0.37],
    [-0.245, -0.07],
  ]
  f.plate(frame, basalt, kite, 0.015, 0.07)
  rim(f, frame, metal, kite, 0.036, 0.018)
  for (const s of sides) {
    for (let j = 0; j < 3; j++) {
      const y = 0.16 - j * 0.114,
        x = 0.2 - j * 0.025
      const slab = [
        [s * (x - 0.083), y + 0.05],
        [s * (x + 0.045), y + 0.088],
        [s * (x + 0.047), y + 0.007],
        [s * (x - 0.08), y - 0.073],
      ]
      f.plate(frame, j % 2 ? rimstone : lapis, slab, 0.078, 0.037)
      f.rod(
        frame,
        rimstone,
        [s * (x - 0.065), y - 0.008, 0.118],
        [s * (x + 0.014), y + 0.043, 0.105],
        0.007,
        0.004,
      )
    }
    f.rod(frame, 0x83cfff, [0, -0.285, 0.091], [s * 0.185, -0.085, 0.1], 0.012, 0.009, true)
  }
  for (const x of [-0.103, 0, 0.103]) {
    const y = 0.255 - 0.18 * Math.abs(x)
    jewel(f, frame, 0xaad6ff, [x, y, 0.071], [0.012, 0.021, 0.008], 0, true)
  }
  const diamond = [
    [0, 0.2],
    [0.108, 0.024],
    [0, -0.17],
    [-0.108, 0.024],
  ]
  rim(f, frame, rimstone, diamond, 0.129, 0.014)
  motif.position.z = 0.14
  jewel(f, motif, 0x617ef2, [0, 0.03, -0.002], [0.092, 0.15, 0.062])
  jewel(f, motif, 0xa2e8ff, [0, 0.03, 0.04], [0.039, 0.105, 0.031], 0, true)
  for (const s of sides) jewel(f, motif, 0x8abfff, [s * 0.095, 0.02, 0], [0.015, 0.028, 0.019], 0, true)
}
function bloom(f, frame, motif, metal) {
  const jade = 0x2f9774,
    sage = 0x88c79a
  for (const s of sides) {
    const vine = [
      [0, -0.36],
      [s * 0.12, -0.24],
      [s * 0.21, -0.07],
      [s * 0.28, 0.1],
      [s * 0.27, 0.25],
    ]
    for (let i = 1; i < vine.length; i++)
      f.rod(frame, metal, [...vine[i - 1], 0.067], [...vine[i], 0.067], 0.022, 0.015)
    for (let i = 0; i < 3; i++) {
      const [x, y] = vine[i + 1]
      const tip = [x + s * (0.145 - i * 0.012), y + 0.115]
      const leaf = [[x, y], [x + s * 0.018, y + 0.09], tip, [x + s * 0.11, y + 0.007]]
      f.plate(frame, i % 2 ? jade : sage, leaf, 0.072, 0.036)
      f.rod(frame, 0xc7de98, [x, y, 0.088], [...tip, 0.089], 0.009, 0.003)
    }
  }
  // Petals are folded along a raised midrib. Their bases meet in a bright seed.
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8,
      dx = Math.sin(a),
      dy = Math.cos(a),
      size = i % 2 ? 0.18 : 0.22
    const coords = [
      [0, 0.025],
      [-0.058, 0.075],
      [-0.067, size * 0.73],
      [0, size],
      [0.067, size * 0.73],
      [0.058, 0.075],
    ]
    const path = coords.map(([x, y]) => [dy * x + dx * y, 0.085 - dx * x + dy * y])
    f.plate(motif, i % 2 ? 0x52b596 : 0x82d3b1, path, 0.105 + 0.008 * (i % 2), 0.047)
    f.rod(
      motif,
      0xb9d994,
      [dx * 0.098, 0.085 + dy * 0.098, 0.161],
      [dx * size, 0.085 + dy * size, 0.119],
      0.007,
      0.0025,
    )
  }
  f.ring(motif, metal, [0, 0.085, 0.152], 0.071, 0.013)
  jewel(f, motif, 0xb5ffe1, [0, 0.085, 0.164], [0.059, 0.069, 0.041], 0, true)
  for (let i = 0; i < 7; i++) {
    const a = (tau * i) / 7
    f.gem(
      motif,
      0xa1ffbe,
      [0.094 * Math.sin(a), 0.085 + 0.094 * Math.cos(a), 0.155],
      [0.013, 0.017, 0.012],
      null,
      true,
    )
  }
}
const makers = { ember, stone, bloom }
export const isSigil = (value) => Object.hasOwn(makers, value)
export function buildSigil(type, metal) {
  const f = forge({ metalness: 0.49, roughness: 0.3 })
  const frame = new T.Group()
  frame.name = 'sigil-' + type
  frame.position.set(0, -0.33, -0.48)
  frame.rotation.y = Math.PI
  const motif = joint(frame, 'sigil-motif')
  // Pins and two articulated suspension straps carry the pilot's own trim color.
  for (const s of sides) {
    f.rod(frame, 0x473a36, [s * 0.26, 0.38, -0.22], [s * 0.175, 0.13, 0.018], 0.023, 0.019)
    f.ring(frame, metal, [s * 0.206, 0.22, -0.065], 0.043, 0.01)
    f.gem(frame, metal, [s * 0.26, 0.38, -0.22], [0.043, 0.043, 0.025])
  }
  makers[type](f, frame, motif, metal)
  f.finish()
  return frame
}
export function animateSigil(motif, type, t, power) {
  if (type === 'ember') {
    motif.scale.set(1 + 0.04 * Math.cos(4 * t), 0.95 + 0.095 * Math.sin(3.8 * t) + 0.17 * power, 1)
    motif.rotation.z = 0.042 * Math.sin(2.2 * t)
  } else if (type === 'stone') {
    motif.rotation.y = 0.54 * Math.sin(1.55 * t)
    motif.position.y = 0.016 * Math.sin(2.5 * t)
    motif.scale.setScalar(1 + 0.13 * power)
  } else {
    motif.rotation.z = 0.12 * Math.sin(1.34 * t)
    motif.scale.setScalar(0.95 + 0.065 * Math.sin(2 * t) + 0.13 * power)
  }
}
