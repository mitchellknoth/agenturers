import { Triangle, Vector3 } from 'three'

// Locate each catchlight on the actual curved UV surface. The wrapped
// vertices behind the temple share UV coordinates with the eyes.
export function onFace(face, u, v) {
  const {
    index,
    attributes: { uv },
  } = face.geometry
  const target = new Vector3(u, v, 0)
  const weights = new Vector3()
  const triangle = new Triangle()
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    triangle.a.set(uv.getX(a), uv.getY(a), 0)
    triangle.b.set(uv.getX(b), uv.getY(b), 0)
    triangle.c.set(uv.getX(c), uv.getY(c), 0)
    if (!triangle.containsPoint(target)) continue
    triangle.getBarycoord(target, weights)
    const p = new Vector3()
    const point = new Vector3()
    point.addScaledVector(face.getVertexPosition(a, p), weights.x)
    point.addScaledVector(face.getVertexPosition(b, p), weights.y)
    point.addScaledVector(face.getVertexPosition(c, p), weights.z)
    if (point.z > 0.12) return face.localToWorld(point)
  }
  throw new Error('Reflection missed the face')
}
