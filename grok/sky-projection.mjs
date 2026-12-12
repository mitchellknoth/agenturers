import { MathUtils, Vector3 } from 'three'

// A fixed window on distant scenery. Translate the stage camera freely, but
// project every ray using the establishing shot's axes, even during a close-up.
const right = new Vector3(),
  up = new Vector3(),
  direction = new Vector3()
export function vistaProjection(matrix, axis, pitch, fov, aspect, artAspect) {
  direction.set(
    -Math.sin(axis) * Math.cos(pitch),
    -Math.sin(pitch),
    -Math.cos(axis) * Math.cos(pitch),
  )
  right.set(Math.cos(axis), 0, -Math.sin(axis))
  up.crossVectors(right, direction)
  const half = Math.tan(MathUtils.degToRad(fov / 2))
  const scale = (0.48 * Math.min(1, artAspect / aspect)) / half
  // Preserve the arch and a little light on narrow screens. Wide shots keep
  // the light break in the upper third, with extra crop below the clouds.
  right
    .multiplyScalar(scale / artAspect)
    .addScaledVector(direction, -0.31 * Math.max(0, 1 - aspect / artAspect))
  up.multiplyScalar(scale).addScaledVector(direction, 0.28 * Math.max(0, 1 - artAspect / aspect))
  return matrix.set(
    right.x,
    right.y,
    right.z,
    up.x,
    up.y,
    up.z,
    direction.x,
    direction.y,
    direction.z,
  )
}
