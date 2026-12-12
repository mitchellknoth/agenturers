import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { meadow } from './meadow.mjs'

export const radius = 11.6
// Keep a clear apron on the front half of the disk, including the
// diagonal from the third seat to the furthest guardian.
function terraceBank(i, rand) {
  const center = [
    -1.47, -1.32, -1.07, -0.94, -0.6, -0.52, -0.36, 0.22, 0.62, 0.71, 0.87, 1.06, 1.39,
  ][i % 13]
  const spread = Math.min(0.18, 1.53 - Math.abs(center))
  const a = center + spread * (rand() + rand() - 1)
  const r = radius - 0.18 - rand() * 0.68
  const scale = 0.19 + Math.abs(center) * 0.19 + 0.27 * rand() - 0.12 * Math.cos(a * 14)
  return { x: r * Math.sin(a), y: -0.018, z: -r * Math.cos(a), scale }
}

export function perimeter(time, rand) {
  const group = new T.Group()
  group.add(meadow(time, rand, terraceBank))
  const parts = []
  const slate = 0x465b6a,
    ivory = 0xc1c1b6,
    gold = 0xd9a95d
  function place(geometry, angle, r, height, color) {
    const positions = geometry.attributes.position
    const paint = new T.Color(color)
    const tones = new Float32Array(3 * positions.count)
    for (let i = 0; i < positions.count; i++) paint.toArray(tones, 3 * i)
    geometry.setAttribute('color', new T.BufferAttribute(tones, 3))
    geometry.translate(0, height, -r).rotateY(-angle)
    parts.push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  // Tapered pedestals rise between the sprigs, each capped with a
  // broken brass instrument echoing the astrolabes on the horizon.
  for (const [a, h, tilt] of [
    [-1.34, 1.26, -0.21],
    [-0.81, 0.54, 0.16],
    [-0.44, 0.25, -0.26],
    [0.33, 0.33, 0.18],
    [0.82, 0.78, -0.13],
    [1.2, 1.18, 0.19],
  ]) {
    const base = radius - 0.48
    for (const [top, bottom, span, y, tint] of [
      [0.4, 0.46, 0.18, 0.07, slate],
      [0.25, 0.34, h, 0.5 * h, slate],
      [0.27, 0.3, 0.08, h - 0.12, gold],
      [0.36, 0.28, 0.08, h - 0.04, ivory],
      [0.33, 0.38, 0.045, h + 0.022, gold],
      [0.17, 0.25, 0.1, h + 0.089, slate],
    ])
      place(new T.CylinderGeometry(top, bottom, span, 8), a, base, y, tint)
    if (h < 0.5) continue
    const w = 0.34 * h
    place(
      new T.TorusGeometry(w, 0.027, 5, 41, 4.74).rotateZ(1.26).rotateY(tilt),
      a,
      base,
      h + 0.08 + w,
      gold,
    )
    place(
      new T.TorusGeometry(w * 0.79, 0.012, 4, 33, 5.17).rotateZ(-1.4).rotateY(-tilt),
      a,
      base,
      h + 0.08 + w,
      ivory,
    )
    place(new T.OctahedronGeometry(0.075).scale(1, 2.15, 1), a, base, h + 0.08 + w, 0x4edbdb)
  }
  const mesh = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.54,
      metalness: 0.26,
    }),
  )
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return group
}
