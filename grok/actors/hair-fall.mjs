import {
  Bone,
  BufferAttribute,
  DetachedBindMode,
  Matrix4,
  MathUtils,
  Mesh,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
} from 'three'
const { smoothstep, lerp } = MathUtils

// Each lock takes one unit across the paint atlas. The inner shell spans
// three. The gathers belong to the rigid crown and share the same brush.
export const fallBands = { lock: 400, lining: 410, cascade: 420, gather: 429 }

// Overlap the crown and the long sections with seven shorter, curved
// locks. Open their tips at different heights to avoid a straight seam.
export function combNape(grid, head, loose, alias, hand) {
  const braided = alias === 'goldveil' || alias === 'glasswing'
  for (let i = -3; i <= 3; i++) {
    const end =
      (0.24 +
        0.06 * Math.sin(i * 2.73 + 1.5) +
        0.06 * Math.sin(i * 4.15) +
        0.09 * Math.cos(i * 0.6)) *
      (alias === 'runekeeper' ? 1.25 : 1)
    const sweep = (braided ? 0.08 : 0.036) * Math.sin(1.34 * i + 0.51) + 0.027 * hand
    grid(
      loose,
      4,
      13,
      (u, t) => {
        const taper = 1 - smoothstep(t, 0.33, 1)
        const a = (i + (u - 0.5) * 1.36 * taper) * 0.375
        const twist = a + hand * 0.31 * (1 - t) ** 2
        const reach = lerp(0.256, -end, t)
        const rad = 0.146 + 0.09 * smoothstep(t, 0, 0.36)
        const x =
          rad * Math.sin(twist) +
          sweep * t * Math.sin(t * Math.PI * 0.91) +
          0.086 * t * t * Math.sin(1.91 * i)
        const ridge = 0.026 * Math.sin(Math.PI * u) * taper
        const z = -0.007 - (rad + ridge) * Math.cos(twist)
        return [x, reach, z]
      },
      1,
      1.025,
      fallBands.cascade + 3 + i,
    )
  }

  // Draw the side sections up to each barrette. A pair of different
  // pitches keeps the part visible around both edges of the clasp.
  if (['runekeeper', 'glasswing', 'goldveil'].includes(alias)) {
    const part = alias === 'goldveil' ? 0.28 : alias === 'glasswing' ? -0.1 : 0
    for (const s of [-1, 1]) {
      for (let band = 0; band < 2; band++) {
        grid(
          head,
          4,
          18,
          (u, t) => {
            const a = lerp(s * (1.7 - 0.05 * band), part - 0.04 * s, t)
            const lift = Math.sin(t * Math.PI)
            const turn = Math.sin(4 * Math.PI * t + s * 0.2)
            const width = (u - 0.5) * (0.069 - 0.007 * band) * (0.15 + lift + 0.26 * t)
            const height =
              0.116 +
              0.139 * (1 - t) -
              0.03 * band -
              0.02 * lift +
              0.01 * s * t +
              width +
              0.009 * turn
            const radius =
              (0.221 +
                0.012 * band +
                0.01 * lift +
                0.018 * Math.sin(Math.PI * u) +
                0.008 * t +
                0.007 * turn) *
              (0.72 + 0.28 * smoothstep(t, 0, 0.4))
            return [radius * Math.sin(a), height, -radius * Math.cos(a)]
          },
          1,
          1.18 - 0.1 * band,
          fallBands.gather + 2 + s * 2 + band,
        )
      }
    }
  }
}

// Before the template is cloned and bound, a probe sees the authored pose.
class HairFall extends SkinnedMesh {
  applyBoneTransform(index, point) {
    return this.skeleton ? super.applyBoneTransform(index, point) : point
  }
}

export function looseLocks(geo, material) {
  const { position: p, uv } = geo.attributes
  if (!uv.array.some((x) => x >= fallBands.lock)) return new Mesh(geo, material)

  // Use one mesh for the loose batch. Cheek locks, braids and the high
  // pony keep their original drape and the seer's bracer correction.
  const joints = new Uint8Array(p.count * 4)
  const weights = new Uint8Array(joints.length)
  const [side, wind] = geo.morphAttributes.position
  for (let i = 0; i < p.count; i++) {
    const id = uv.getX(i),
      t = uv.getY(i),
      h = -p.getY(i),
      x = p.getX(i)
    if (id < fallBands.lock) {
      weights[4 * i] = 255
      continue
    }
    const w = smoothstep(h, -0.085, 0.193)
    const lower = Math.round(w * 255)
    joints[4 * i] = 2
    joints[4 * i + 1] = 1
    weights[4 * i] = 255 - lower
    weights[4 * i + 1] = lower

    // Use absolute height through the collar, irrespective of lock length.
    // The first curve rounds the shoulders, the second follows the train.
    // Depth relief vanishes at a point so the two edges really do meet.
    const seam = 0.192 + 0.182 * smoothstep(h, -0.05, 0.28) + 0.366 * smoothstep(h, 0.123, 0.815)
    const taper = 1 - smoothstep(t, 0.6, 1)
    const crest = Math.sin(Math.PI * (id % 1)) * taper
    let depth = seam
    if (id < fallBands.lining) depth += 0.022 + 0.039 * crest + 0.016 * Math.sin(x * 22 + t * 7)
    if (id >= fallBands.cascade)
      depth += 0.066 + 0.024 * crest + 0.036 * Math.sin(x * 15 + t * 2.2) * t * t
    p.setZ(i, lerp(p.getZ(i), -depth, smoothstep(h, -0.076, 0.161)))

    // Keep the existing springs out at the tips. Applying their full
    // displacement at the collar would count shoulder travel twice.
    const end = smoothstep(h, 0.2, 0.85)
    wind.setXYZ(
      i,
      wind.getX(i) * 0.52,
      0.046 * end,
      -0.086 * end - 0.021 * w - 0.014 * end * Math.sin(x * 21 + h * 12),
    )
    side.setXYZ(i, side.getX(i) * (0.32 + 0.5 * end), 0, side.getZ(i) * 0.38)
  }
  geo.setAttribute('skinIndex', new BufferAttribute(joints, 4))
  geo.setAttribute('skinWeight', new BufferAttribute(weights, 4, true))
  geo.computeVertexNormals()
  const mesh = new HairFall(geo, material)
  mesh.boundingSphere = new Sphere(new Vector3(0, -0.5, -0.37), 1.52)
  return mesh
}

// The roots follow the skull, the lower hair rides over the cloak. Work
// in the shared chest frame so heading, world position and roster zoom
// cancel. Each clone owns its own palette and bone texture.
export function bindHair({ head, looseHair: mesh, tresses, mantle }) {
  if (!mesh?.isSkinnedMesh) return
  const guide = new Bone(),
    anchor = new Bone(),
    pose = new Skeleton([new Bone(), guide, anchor])
  mesh.bindMode = DetachedBindMode
  mesh.bind(pose, new Matrix4())
  function frames() {
    head.updateMatrix()
    tresses.updateMatrix()
    mantle.updateMatrix()
  }
  frames()
  const neutral = tresses.matrix.clone()
  const rest = mantle.matrix.clone().invert().multiply(head.matrix).multiply(neutral)
  return {
    sample() {
      frames()
      anchor.matrixWorld.copy(tresses.matrix).invert().multiply(neutral)
      guide.matrixWorld
        .multiplyMatrices(head.matrix, tresses.matrix)
        .invert()
        .multiply(mantle.matrix)
        .multiply(rest)
    },
    dispose() {
      pose.dispose()
    },
  }
}
