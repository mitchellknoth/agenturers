import * as T from 'three'

const offsets = [-0.7, 0.4, 0.97, 1.18]
const segments = 12
const up = new T.Vector3(0, 1, 0)
const point = new T.Vector3()
const side = new T.Vector3()

// Sample both the projectile and its wake on one curve, from the release
// hand to the posed sternum. All offsets vanish at contact.
export function strikePoint(out, from, to, style, t) {
  out.lerpVectors(from, to, t)
  const arch = Math.sin(Math.PI * t)
  side.subVectors(to, from).cross(up).normalize()
  if (style === 'sweep') {
    out.addScaledVector(side, 0.64 * arch)
    out.y += 0.25 * arch * (1 - 1.6 * t)
  } else if (style === 'flight') out.y += 0.45 * arch
  else {
    out.addScaledVector(side, 0.23 * arch * Math.cos(Math.PI * t))
    out.y += 0.35 * arch
  }
  return out
}

export function wakeGeometry() {
  const g = new T.BufferGeometry()
  const vertices = 4 * (segments + 1)
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(T.DynamicDrawUsage))
  // The dry tail loses coverage; the fine outer filament stays lighter at
  // the nib. This gradient travels with the strip without texture uploads.
  const tint = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    tint.push(.6, .44, .46, .12 + .36*t, 1, .94, .88, .18 + .62*t,
      .94, .92, 1, .26 + .64*t, 1, 1, 1, .42 + .58*t)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 4))
  const ix = []
  for (let i = 0; i < segments; i++)
    for (const offset of [0, 2]) {
      const k = i * 4 + offset
      ix.push(k, k + 1, k + 4, k + 1, k + 5, k + 4)
    }
  g.setIndex(ix)
  return g
}

export function traceWake(mesh, from, to, style, progress) {
  const start = Math.max(0, progress - (style === 'flight' ? 0.31 : 0.48))
  const end = Math.min(1, progress)
  mesh.visible = end > start
  if (!mesh.visible) return
  const attr = mesh.geometry.attributes.position
  for (let i = 0; i <= segments; i++) {
    const fraction = i / segments, t = start + (end - start) * fraction
    strikePoint(point, from, to, style, t)
    const taper = Math.sin(Math.PI * fraction) * Math.min(1, (end - start) * 4)
    const width = (style === 'sweep' ? 0.115 : style === 'spell' ? 0.067 : 0.034) * taper
    // The spell winds around the flight path; the blade leaves two nested
    // cuts. Both strips taper to the same endpoints as the arrow feather.
    const angle = style === 'spell' ? t * 9 : style === 'sweep' ? -0.62 + t * 1.9 : 0.4
    for (let j = 0; j < 4; j++) {
      const offset = width * offsets[j]
      attr.setXYZ(i * 4 + j, point.x + side.x * offset * Math.sin(angle),
        point.y + offset * Math.cos(angle), point.z + side.z * offset * Math.sin(angle))
    }
  }
  attr.needsUpdate = true
}
