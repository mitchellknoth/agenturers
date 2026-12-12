import * as T from 'three'

// The mask shares its lifetime with the receiving material. Project only
// details attached to the same joint, never the arms or a hanging mantle.
// The square spans 0.4 units, centered on local x = 0.
export function bakeContact(bone, receiver, slot, { originY, minZ, soften = false }) {
  const target = bone.getObjectByName(receiver)
  const size = 128
  const coverage = new Uint8Array(size * size)
  const scale = size / 0.4
  for (const mesh of bone.children) {
    if (!mesh.isMesh || mesh === target) continue
    const p = mesh.geometry.attributes.position
    // Hair ribbons reuse vertices. Rigid ornament batches are triangle lists.
    const indices = mesh.geometry.index?.array
    for (let i = 0; i < (indices?.length ?? p.count); i += 3) {
      const a = indices ? indices[i] : i
      const b = indices ? indices[i + 1] : i + 1
      const c = indices ? indices[i + 2] : i + 2
      if (Math.max(p.getZ(a), p.getZ(b), p.getZ(c)) < minZ) continue
      const x = (p.getX(a) + 0.2) * scale - 0.5
      const y = (p.getY(a) - originY) * scale - 0.5
      const ax = (p.getX(b) - p.getX(a)) * scale
      const ay = (p.getY(b) - p.getY(a)) * scale
      const bx = (p.getX(c) - p.getX(a)) * scale
      const by = (p.getY(c) - p.getY(a)) * scale
      const determinant = ax * by - ay * bx
      if (Math.abs(determinant) < 1e-6) continue
      const left = Math.max(0, Math.ceil(x + Math.min(0, ax, bx)))
      const right = Math.min(size - 1, Math.floor(x + Math.max(0, ax, bx)))
      const bottom = Math.max(0, Math.ceil(y + Math.min(0, ay, by)))
      const top = Math.min(size - 1, Math.floor(y + Math.max(0, ay, by)))
      for (let row = bottom; row <= top; row++) {
        for (let col = left; col <= right; col++) {
          const s = ((col - x) * by - (row - y) * bx) / determinant
          const t = ((row - y) * ax - (col - x) * ay) / determinant
          if (s >= 0 && t >= 0 && s + t <= 1) coverage[row * size + col] = 255
        }
      }
    }
  }
  if (soften) feather(coverage, size)
  const mask = new T.DataTexture(coverage, size, size, T.RedFormat)
  mask.generateMipmaps = true
  mask.magFilter = T.LinearFilter
  mask.minFilter = T.LinearMipMapLinearFilter
  mask.needsUpdate = true
  const { material } = target
  material.uniforms[slot].value = mask
  material.addEventListener('dispose', () => mask.dispose())
}

// One-pixel penumbra at the rim. Use separable passes before mipmapping
// so the shade under narrow chains survives changes in distance.
function feather(values, width) {
  const temp = new Uint8Array(values.length)
  for (let i = 0; i < values.length; i++) {
    const col = i % width
    temp[i] =
      (values[col ? i - 1 : i] + 2 * values[i] + values[col + 1 < width ? i + 1 : i] + 2) >> 2
  }
  for (let i = 0; i < values.length; i++) {
    const before = i < width ? i : i - width
    const after = i + width >= values.length ? i : i + width
    values[i] = (temp[before] + 2 * temp[i] + temp[after] + 2) >> 2
  }
}
