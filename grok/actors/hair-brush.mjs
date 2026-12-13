// The crown and loose ends share a paint direction, stored in UVs from
// root to tip. One indexed batch per joint also keeps the swing weights
// continuous across duplicated seams.
import * as T from 'three'
import { bracerSweep, gatherTemple } from './seer-hair.mjs'
import { bakeDrape } from './drape.mjs'
import { looseLocks } from './hair-fall.mjs'
import { hairMaterial } from './hair-paint.mjs'

export function hairBrush(loose, base, shine, gilded) {
  const batches = new Map()
  const tailRanges = []
  let stroke = 31
  function grid(parent, cols, rows, point, strands = 1, tone = 1, offset = 0, tailArc, chestLift) {
    if (!batches.has(parent)) batches.set(parent, { p: [], uv: [], shade: [], ix: [] })
    const { p, uv, shade, ix } = batches.get(parent),
      start = p.length / 3
    if (parent === loose && tailArc) tailRanges.push({ start, cols, rows, tailArc, chestLift })
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          t = j / rows
        p.push(...point(u, t))
        uv.push(offset + u * strands, t)
        shade.push(tone)
        if (i < cols && j < rows) {
          const a = start + j * (cols + 1) + i,
            b = a + cols + 1
          ix.push(a, b, a + 1, a + 1, b, b + 1)
        }
      }
  }
  function ribbon(parent, path, width, tone = 1, bend, chestLift) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
    // The locks that turn over the collar need a round bend at the jaw.
    const segments = Math.ceil(Math.max(11, path.length * (path.length > 12 ? 1.5 : 2.3)))
    // Give the two turns around Goldveil's jaw a few more rows.
    const steps = chestLift !== undefined ? 2 * segments : gilded && bend ? 32 : segments
    const frames = Array.from({ length: steps + 1 }, (_, j) => {
      const t = j / steps,
        p = curve.getPoint(t),
        tangent = curve.getTangent(t)
      const out = new T.Vector3(p.x, Math.max(-0.06, p.y - 0.12) * 0.58, p.z + 0.012).normalize()
      const side = tangent.clone().cross(out).normalize()
      return { p, side, normal: side.clone().cross(tangent).normalize() }
    })
    // Keep the same edge on the same side around a tight curl.
    for (let j = 1; j < frames.length; j++)
      if (frames[j].side.dot(frames[j - 1].side) < 0) {
        frames[j].side.negate()
        frames[j].normal.negate()
      }
    grid(
      parent,
      width < 0.013 ? 1 : 2,
      steps,
      (u, t) => {
        const { p, side, normal } = frames[Math.round(t * steps)]
        const widthAt = width * (0.16 + 0.98 * Math.sin(Math.PI * t ** 0.76) ** 0.68) * (1 - t ** 2.4)
        return p
          .clone()
          .addScaledVector(side, (2 * u - 1) * widthAt)
          .addScaledVector(normal, (0.14 * Math.sin(Math.PI * u) - 0.035 * u) * widthAt)
          .toArray()
      },
      1,
      tone,
      stroke++,
      bend,
      chestLift,
    )
  }
  function finish(hasBracerSweep) {
    const material = hairMaterial(base, shine, gilded)
    for (const [joint, { p, uv, shade, ix }] of batches) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setAttribute('pigment', new T.Float32BufferAttribute(shade, 1))
      g.setIndex(ix)
      if (joint === loose && hasBracerSweep) gatherTemple(g.attributes.position)
      g.computeVertexNormals()
      if (joint === loose) {
        bakeDrape('tresses', g, [g])
        if (hasBracerSweep) g.morphAttributes.position.push(bracerSweep(g.attributes.position))
        // A high-tied tail bends along its arc, including the outward bend
        // above the ears. Keep the cuff pinned and use the rig's two existing
        // spring channels, with no runtime simulation or extra draw batch.
        const [side, trail] = g.morphAttributes.position
        for (const { start, cols, rows, tailArc, chestLift } of tailRanges) {
          for (let j = 0; j <= rows; j++) {
            const t = T.MathUtils.smoothstep(tailArc(j / rows), 0.25, 1)
            for (let i = 0; i <= cols; i++) {
              const k = start + j * (cols + 1) + i
              side.setXYZ(k, 0.26 * t, -0.036 * t, 0.075 * t)
              // Locks worn over the jacket lift away from the chest.
              const dz = chestLift === undefined
                ? -0.28 * t
                : chestLift * T.MathUtils.clamp((0.13 - g.attributes.position.getY(k)) / 0.6, 0, 1) ** 2
              trail.setXYZ(k, -0.06 * t, 0.115 * t, dz)
            }
          }
        }
      }
      const mesh = joint === loose ? looseLocks(g, material) : new T.Mesh(g, material)
      mesh.name = joint === loose ? 'looseHair' : 'hairCrown'
      joint.add(mesh)
    }
  }
  return { grid, ribbon, finish }
}
