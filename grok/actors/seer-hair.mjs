import { Int16BufferAttribute, MathUtils } from 'three'

// The front fall passes over the collarbone before dropping down the
// jacket. Leave the roots fixed where they disappear under the temple.
export function overCollar(path) {
  return path.map(([x, y, z]) => {
    const drop = Math.min(1, Math.max(0, (0.04 - y) / 0.73))
    return [x, y, z + 0.22 * drop * drop * (3 - 2 * drop)]
  })
}

// Below the temples the front locks settle toward the sternum as the
// forearms lift across them. The crown and the fall behind the back stay pinned.
export function bracerSweep(position) {
  const shape = new Int16BufferAttribute(new Int16Array(position.count * 3), 3, true)
  shape.name = 'bracerSweep'
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    if (z < 0.10) continue
    const fall = MathUtils.smoothstep(-y, 0, 0.51)
    // Draw the outer fall in toward the sternum as the arm lifts.
    // Keep the order of neighboring edges as the lock narrows.
    const collar = MathUtils.smoothstep(-y, 0.05, 0.24) * (1 - MathUtils.smoothstep(-y, 0.27, 1.06))
    const draw = MathUtils.lerp(0.12 * Math.sign(x) * fall, 0.82 * x, collar)
    shape.setXYZ(i, -draw, 0, -0.07 * fall + 0.08 * collar)
  }
  return shape
}

// Gather the front sections in front of the ear. Fit the finished edges,
// since the ribbon widths would otherwise spill across the cheek in profile.
export function gatherTemple(position) {
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    const z = position.getZ(i)
    // Ease out of the tuck over the full turn from the ear to the collar.
    if (z < 0.035 || y > 0.21 || y < -0.4) continue
    const weight = MathUtils.smoothstep(y, -0.4, -0.045) *
      (1 - MathUtils.smoothstep(y, 0.075, 0.21))
    const tucked = 0.049 + 0.24 * (z - 0.035)
    position.setZ(i, MathUtils.lerp(z, tucked, weight))
  }
}
