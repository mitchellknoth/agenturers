import { Box3, Ray, Vector3 } from 'three'

export function surfaces(joint) {
  return joint.children
    .filter((child) => child.isMesh)
    .flatMap((mesh) => {
      const points = mesh.geometry.attributes.position
      const result = []
      for (let i = 0; i < points.count; i += 3) {
        const vertices = [i, i + 1, i + 2].map((index) =>
          new Vector3().fromBufferAttribute(points, index),
        )
        result.push({ vertices, box: new Box3().setFromPoints(vertices) })
      }
      return result
    })
}

// Sample indexed and merged surfaces after the current skin and morph
// transforms. The triangles stay in the input mesh's local frame.
export function deformed(mesh) {
  const {
    index,
    attributes: { position },
  } = mesh.geometry
  const points = Array.from({ length: position.count }, (_, i) =>
    mesh.getVertexPosition(i, new Vector3()),
  )
  const vertex = (i) => points[index ? index.getX(i) : i]
  const triangles = []
  for (let i = 0; i < (index ?? position).count; i += 3) {
    const vertices = [vertex(i), vertex(i + 1), vertex(i + 2)]
    triangles.push({ vertices, box: new Box3().setFromPoints(vertices) })
  }
  return triangles
}

// Work in the second joint's space so its triangle bounds can be reused for the entire turn.
export function crosses(moving, fixed, transform, hinge) {
  const ray = new Ray(),
    hit = new Vector3()
  function cuts(a, b, tri) {
    ray.origin.copy(a)
    ray.direction.subVectors(b, a).normalize()
    return (
      ray.intersectTriangle(...tri, false, hit) &&
      hit.distanceToSquared(a) < a.distanceToSquared(b) &&
      (!hinge || hit.distanceToSquared(hinge.center) > hinge.radius ** 2)
    )
  }
  for (const source of moving) {
    const t = source.vertices.map((v) => v.clone().applyMatrix4(transform))
    const box = new Box3().setFromPoints(t)
    for (const target of fixed) {
      if (!target.box.intersectsBox(box)) continue
      const f = target.vertices
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3
        if (cuts(t[i], t[j], f) || cuts(f[i], f[j], t)) return true
      }
    }
  }
  return false
}
