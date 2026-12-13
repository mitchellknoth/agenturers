import { lilacDrop } from './lilac-drop.mjs'
import * as T from 'three'
import { coiffure } from './coiffure.mjs'
import { joint } from './forge.mjs'
import { sculptExpressions } from './expressions.mjs'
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
// Keep the crown and hair seam consistent. Sculpt the lower face separately,
// then fit the eye paint to its sockets. The lash arcs use the same UV space.
function fitHead(breadth, mandible, extension, bridge, spacing, span, tilt, top, bottom) {
  return { breadth, mandible, extension, bridge, spacing, span, tilt, top, bottom }
}
// The first four values are dimensions. Spacing, span and lift place the
// eyes, then the last pair describes the lash centers in the painted cell.
// prettier-ignore
const proportions = {
  marshal:     fitHead(1.025, 1.015,  0.003, 1.08, 0.273, 0.348,  0.016, 0.315, 0.422),
  ironwright:  fitHead(1.052, 1.098,  0.006, 1.14, 0.271, 0.346, -0.008, 0.313, 0.411),
  pathfinder:  fitHead(0.998, 0.992, -0.008, 0.86, 0.283, 0.352,  0.005, 0.302, 0.454),
  runekeeper:  fitHead(0.967, 0.932,  0.007, 0.98, 0.289, 0.358,  0.031, 0.325, 0.427),
  glasswing:   fitHead(0.978, 0.963, -0.002, 0.89, 0.279, 0.361, -0.023, 0.321, 0.415),
  watchtower:  fitHead(1.044, 1.058,  0.012, 1.23, 0.261, 0.345,  0.019, 0.295, 0.391),
  aegis:       fitHead(1.009, 1.018, -0.002, 1.04, 0.282, 0.381,  0.001, 0.306, 0.394),
  thorn:       fitHead(0.965, 0.944,  0.002, 0.92, 0.287, 0.376,  0.039, 0.319, 0.425),
  astrolabe:   fitHead(1.007, 0.961,  0.009, 1.13, 0.273, 0.349, -0.019, 0.313, 0.418),
  oathkeeper:  fitHead(0.986, 0.958,  0.001, 0.97, 0.284, 0.338, -0.015, 0.331, 0.443),
  goldveil:    fitHead(0.993, 0.982, -0.009, 0.85, 0.279, 0.36,   0.018, 0.311, 0.45),
  augur:       fitHead(0.968, 0.934,  0.006, 1.03, 0.288, 0.37,  -0.004, 0.343, 0.445),
  herald:      fitHead(1.026, 0.988, -0.004, 1.01, 0.278, 0.351,  0.008, 0.309, 0.411),
}
// Radii and longitudinal center of horizontal sections, from chin to crown.
const sections = new T.CatmullRomCurve3(
  [
    [-0.161, 0.006, 0.022],
    [-0.157, 0.022, 0.041],
    [-0.146, 0.046, 0.066],
    [-0.119, 0.088, 0.106],
    [-0.083, 0.124, 0.136],
    [-0.049, 0.144, 0.151],
    [-0.012, 0.16, 0.166],
    [0.015, 0.168, 0.17],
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
function sculpt(
  { breadth, mandible, extension, bridge, spacing, span, tilt, top, bottom },
  openSmile,
) {
  const vertices = [],
    indices = [],
    uv = []
  const columns = 64,
    rows = 48
  for (let j = 0; j <= rows; j++) {
    // Put the closely spaced contour rings under the chin and across
    // the mouth. The covered crown can use a wider spacing.
    const t = j / rows
    const y = -0.161 + 0.506 * (t - 0.138 * Math.sin(Math.PI * t))
    const r = section(y)
    const chin = 0.094 * Math.exp(-((y + 0.161) / 0.051))
    const angularity = (mandible - 1) * (1 + 0.55 * (1 - T.MathUtils.smoothstep(y, -0.156, -0.082)))
    const jaw = 1 + angularity * Math.exp(-(((y + 0.115) / 0.056) ** 2))
    const radius = r.x * T.MathUtils.lerp(breadth, 1, T.MathUtils.smoothstep(y, 0.044, 0.17)) * jaw
    const underside = 1 - T.MathUtils.smoothstep(y, -0.162, -0.027)
    for (let i = 0; i < columns; i++) {
      const a = tau * (i / columns - 0.5)
      const c = Math.cos(a)
      const x = radius * Math.sin(a)
      const cheek = Math.abs(x)
      const relief =
        0.012 * bridge * gaussian(x, y, 0, 0.023, 0.024, 0.05) +
        0.022 * bridge * gaussian(x, y, 0, -0.01, 0.021, 0.021) +
        0.005 * gaussian(cheek, y, 0.015, -0.022, 0.014, 0.013) +
        0.009 * gaussian(cheek, y, 0.105, 0.017, 0.058, 0.051) -
        0.004 * gaussian(cheek, y, 0.079, 0.067, 0.051, 0.029) +
        // The open smile has a wider gap between its painted lip edges.
        0.012 * gaussian(x, y, 0, openSmile ? -0.052 : -0.06, 0.048, 0.013) +
        0.011 * gaussian(x, y, 0, openSmile ? -0.088 : -0.079, 0.034, openSmile ? 0.01 : 0.008) +
        0.008 * gaussian(x, y, 0, -0.119, 0.05, 0.023)
      // Taper the underside toward the ear and keep the mouth fixed. This
      // gives the chin a readable edge in profile without stretching the lips.
      const rise = 0.013 * (1 - c) * T.MathUtils.smoothstep(cheek, 0.02, 0.145) * underside
      vertices.push(x, y - extension * underside + rise, chin + r.z * c + relief * Math.max(0, c))
      // Preserve the painted width of the nose and mouth in elevation. Wrap
      // the outer lash over the cheek rather than projecting through the ear.
      const lower = 1 - T.MathUtils.smoothstep(y, -0.06, 0.014)
      const width = T.MathUtils.lerp(spacing * breadth, 0.244, lower)
      const u = 0.5 + (x + 0.17 * (a - Math.sin(a)) * r.x) / width
      // Give the iris and upper lash more room while pinning the corners
      // of the mouth. The animated eyelid uses this same coordinate.
      const eye = 1 - T.MathUtils.smoothstep(Math.abs(y - 0.054), 0.018, 0.096)
      const v = T.MathUtils.lerp(
        0.344 + (0.061 - y) / (y < 0.061 ? 0.28 : 0.32),
        (top + bottom) * 0.5 + (0.054 - y) / span + tilt * (cheek / 0.077 - 1),
        eye,
      )
      // Register the painted nose mark on the model's tip. Keep the
      // eyelids, lips and cheek pigment outside this small adjustment.
      const tip = 0.048 * gaussian(cheek, y, 0, -0.019, 0.022, 0.021)
      uv.push(u, v + tip)
      if (j === rows) continue
      const k = j * columns + i,
        b = j * columns + ((i + 1) % columns)
      indices.push(k, b, k + columns, b, b + columns, k + columns)
    }
  }
  // The underside becomes visible from below during an upward cast.
  // Close both polar rings, winding the upper cap in the opposite direction.
  const center = vertices.length / 3
  vertices.push(0, -0.162 - extension, 0.094, 0, 0.347, 0)
  uv.push(0.5, 1.14, 0.5, -0.54)
  const end = rows * columns
  for (let i = 0; i < columns; i++) {
    const next = (i + 1) % columns
    indices.push(center, next, i, center + 1, end + i, end + next)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  // The lower front of the jaw, including its expression morphs.
  geo.userData.chin = columns / 2
  geo.computeVertexNormals()
  return geo
}

export function portrait(w, head, kind, alias, iris) {
  if (!Object.hasOwn(looks, alias))
    alias = { warden: 'marshal', seer: 'runekeeper', ranger: 'pathfinder' }[kind]
  const [hair, shine, skin, sweep, length] = looks[alias]
  const fit = proportions[alias]
  const { breadth, top, bottom } = fit
  const geometry = sculpt(fit, alias === 'goldveil')
  sculptExpressions(geometry, alias)
  const face = new T.Mesh(geometry, faceMaterial(alias, skin, [top, bottom]))
  face.name = 'facePaint'
  head.add(face)
  joint(head, 'lashes', 0, 0.062, 0)
  const metal = ['seer', 'ranger'].includes(kind) ? 0xd6b87c : 0xbac6d2
  for (const side of [-1, 1]) {
    const x = side * 0.177 * breadth
    w.gem(head, skin, [x, 0.043, -0.002], [0.026, 0.047, 0.022], null, 'skin')
    w.gem(
      head,
      new T.Color(skin).multiplyScalar(0.61).getHex(),
      [x + 0.011 * side, 0.048, 0.012],
      [0.012, 0.027, 0.008],
      null,
      'skin',
    )
    if (alias === 'runekeeper') {
      lilacDrop(w, head, side)
      continue
    }
    w.ring(head, metal, [side * 0.19, 0.004, 0.016], 0.016, 0.0027, [0, side * 0.5, 0])
    if (side === Math.sign(sweep) || length > 0.39) {
      w.rod(head, metal, [side * 0.19, -0.009, 0.016], [side * 0.193, -0.045, 0.015], 0.0025)
      w.gem(head, iris, [side * 0.193, -0.052, 0.015], [0.007, 0.016, 0.005])
    }
  }
  coiffure(w, head, alias, hair, shine, length)
  return skin
}
