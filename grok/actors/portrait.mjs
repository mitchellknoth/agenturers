import * as T from 'three'
import { coiffure } from './coiffure.mjs'
import { joint } from './forge.mjs'
import { faceMaterial } from './face-paint.mjs'

const tau = Math.PI * 2
// Hair, rim light, complexion, characteristic sweep, and fall of the side locks.
const looks = {
  marshal: [0x56232f, 0xcd7164, 0xf2bc95, 0.9, 0.32],
  ironwright: [0x313447, 0x8291ac, 0xae785d, -0.9, 0.15],
  watchtower: [0x543b2d, 0xcd9a65, 0xce936e, 0.3, 0.27],
  aegis: [0x273c50, 0x74acb8, 0xa97863, -0.5, 0.38],
  oathkeeper: [0xc1a383, 0xffeabc, 0xdfac8b, -0.95, 0.4],
  runekeeper: [0x403452, 0xc695dd, 0xbe8d76, 0.6, 0.59],
  glasswing: [0x8fc1be, 0xe5ffeb, 0xf0c7ac, -0.8, 0.56],
  astrolabe: [0x383957, 0x9b9fc8, 0xb67d64, 0.9, 0.48],
  augur: [0x8b4f50, 0xe49c8f, 0xe3b89b, -0.4, 0.54],
  pathfinder: [0x3a4441, 0x9da980, 0xd8a97e, 0.85, 0.27],
  thorn: [0x69364d, 0xd08599, 0xb17863, -0.75, 0.37],
  goldveil: [0xb17e3d, 0xfce49e, 0xe7b48d, 0.5, 0.57],
  herald: [0x383749, 0x8c90bb, 0xc9886a, -0.55, 0.22],
}
// Radii and longitudinal center of horizontal sections, from chin to crown.
const sections = new T.CatmullRomCurve3(
  [
    [-0.161, 0.007, 0.033],
    [-0.142, 0.046, 0.077],
    [-0.111, 0.085, 0.116],
    [-0.072, 0.127, 0.144],
    [-0.017, 0.161, 0.161],
    [0.041, 0.18, 0.173],
    [0.106, 0.184, 0.179],
    [0.183, 0.181, 0.169],
    [0.25, 0.164, 0.141],
    [0.307, 0.12, 0.109],
    [0.345, 0.038, 0.046],
  ].map(([y, x, z]) => new T.Vector3(x, y, z)),
)
const gaussian = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
const rings = Array.from({ length: 193 }, (_, i) => sections.getPoint(i / 192))
function section(y) {
  let low = 0,
    high = rings.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (rings[mid].y < y) low = mid
    else high = mid
  }
  const a = rings[low],
    b = rings[high]
  return a.clone().lerp(b, T.MathUtils.clamp((y - a.y) / (b.y - a.y), 0, 1))
}

// One continuous indexed surface from the jaw to the crown. Forehead, cheeks
// and chin have independent sections so the lips also read in silhouette.
function sculpt(breadth, strong) {
  const vertices = [],
    indices = [],
    uv = []
  const columns = 64,
    rows = 48
  for (let j = 0; j <= rows; j++) {
    const y = -0.161 + (0.506 * j) / rows
    const r = section(y)
    const chin = 0.071 * Math.exp(-((y + 0.161) / 0.082))
    const jaw = 1 + (strong ? 0.003 : -0.043) * Math.exp(-(((y + 0.087) / 0.055) ** 2))
    for (let i = 0; i < columns; i++) {
      const a = tau * (i / columns - 0.5)
      const c = Math.cos(a)
      const x = r.x * breadth * Math.sin(a) * jaw
      const cheek = Math.abs(x)
      const relief =
        0.01 * gaussian(x, y, 0, 0.036, 0.023, 0.062) +
        0.017 * gaussian(x, y, 0, -0.016, 0.021, 0.021) +
        0.004 * gaussian(cheek, y, 0.018, -0.021, 0.014, 0.013) +
        0.013 * gaussian(cheek, y, 0.105, 0.017, 0.058, 0.051) -
        0.006 * gaussian(cheek, y, 0.079, 0.067, 0.051, 0.029) +
        0.006 * gaussian(x, y, 0, -0.065, 0.053, 0.021) +
        0.003 * gaussian(x, y, 0, -0.076, 0.037, 0.005) +
        0.005 * gaussian(x, y, 0, -0.117, 0.048, 0.025)
      vertices.push(x, y, chin + r.z * c + relief * Math.max(0, c))
      // Preserve the painted width of the nose and mouth in elevation. Wrap
      // the outer lash over the cheek rather than projecting through the ear.
      const lower = 1 - T.MathUtils.smoothstep(y, -0.06, 0.014)
      const width = (strong ? 0.28 : 0.29) * breadth - lower * 0.04
      const u = 0.5 + (x + 0.17 * (a - Math.sin(a)) * r.x) / width
      // Give the iris and upper lash more room while pinning the corners
      // of the mouth. The animated eyelid uses this same coordinate.
      const eye = 1 - T.MathUtils.smoothstep(Math.abs(y - 0.054), 0.018, 0.096)
      const v = T.MathUtils.lerp(
        0.344 + (0.061 - y) / (y < 0.061 ? 0.28 : 0.32),
        0.344 + (0.054 - y) / (strong ? 0.374 : 0.408),
        eye,
      )
      uv.push(u, v)
      if (j === rows) continue
      const k = j * columns + i,
        b = j * columns + ((i + 1) % columns)
      indices.push(k, b, k + columns, b, b + columns, k + columns)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function portrait(w, head, kind, alias, iris) {
  if (!Object.hasOwn(looks, alias))
    alias = { warden: 'marshal', seer: 'runekeeper', ranger: 'pathfinder' }[kind]
  const [hair, shine, skin, sweep, length] = looks[alias]
  const strong = ['ironwright', 'watchtower', 'marshal', 'herald', 'astrolabe', 'aegis'].includes(
    alias,
  )
  const breadth = strong ? 1.045 : 0.978
  const face = new T.Mesh(sculpt(breadth, strong), faceMaterial(alias, skin))
  face.name = 'facePaint'
  head.add(face)
  joint(head, 'lashes', 0, 0.062, 0)
  const metal = ['seer', 'ranger'].includes(kind) ? 0xd6b87c : 0xbac6d2
  for (const side of [-1, 1]) {
    const x = side * 0.177 * breadth
    w.gem(head, skin, [x, 0.043, -0.002], [0.026, 0.047, 0.022], null, 'textile')
    w.gem(
      head,
      new T.Color(skin).multiplyScalar(0.61).getHex(),
      [x + 0.011 * side, 0.048, 0.012],
      [0.012, 0.027, 0.008],
      null,
      'textile',
    )
    w.ring(head, metal, [side * 0.19, 0.004, 0.016], 0.016, 0.0027, [0, side * 0.5, 0])
    if (side === Math.sign(sweep) || length > 0.39) {
      w.rod(head, metal, [side * 0.19, -0.009, 0.016], [side * 0.193, -0.045, 0.015], 0.0025)
      w.gem(head, iris, [side * 0.193, -0.052, 0.015], [0.007, 0.016, 0.005])
    }
  }
  coiffure(w, head, alias, hair, shine, length)
  return skin
}
