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
    shape.setXYZ(i, -0.12 * Math.sign(x) * fall, 0, -0.07 * fall)
  }
  return shape
}
