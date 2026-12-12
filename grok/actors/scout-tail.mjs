// The gathered tail keeps its narrow neck through the sun clasp. Beyond it
// three cubic spans share tangents, from the lifted arc to the upturned tip.
import { CubicBezierCurve3, Vector3 } from 'three'

const curves = [
  [
    [-0.075, 0.245, -0.066],
    [-0.18, 0.285, -0.093],
    [-0.301, 0.459, -0.109],
    [-0.392, 0.348, -0.18],
  ],
  [
    [-0.392, 0.348, -0.18],
    [-0.483, 0.237, -0.251],
    [-0.464, 0.035, -0.394],
    [-0.481, -0.173, -0.456],
  ],
  [
    [-0.481, -0.173, -0.456],
    [-0.498, -0.381, -0.518],
    [-0.621, -0.554, -0.564],
    [-0.654, -0.481, -0.548],
  ],
].map((points) => new CubicBezierCurve3(...points.map((p) => new Vector3(...p))))

function section(t) {
  const span = Math.min(2, Math.floor(t * 3))
  const at = t * 3 - span
  const p = curves[span].getPoint(at)
  const tangent = curves[span].getTangent(at)
  const side = new Vector3(tangent.y, -tangent.x, 0).normalize()
  const normal = side.clone().cross(tangent).normalize()
  const radius =
    0.081 * Math.sin(Math.PI * t ** 0.85) ** 0.8 * (1 - 0.19 * Math.exp(-(((t - 0.14) / 0.08) ** 2)))
  return { p, side, normal, radius }
}

export function scoutTail(brush, loose) {
  const rows = 39
  const frames = Array.from({ length: rows + 1 }, (_, j) => section(j / rows))
  brush.grid(
    loose,
    24,
    rows,
    (u, t) => {
      const { p, side, normal, radius } = frames[Math.round(t * rows)]
      const a = 2 * Math.PI * u + 1.2 * t
      return p
        .clone()
        .addScaledVector(side, radius * Math.cos(a))
        .addScaledVector(normal, 0.71 * radius * Math.sin(a))
        .toArray()
    },
    3,
    1.03,
    82,
    (t) => t,
  )

  // The outside lock peels away below the crest, the inner one curls up
  // behind it. Their roots share the motion of the underlying cross-section.
  for (const [start, end, angle, width, peel, drop] of [
    [0.17, 0.92, 1.19, 0.037, 0.04, -0.065],
    [0.36, 0.97, -0.45, 0.03, 0.074, 0.067],
    [0.17, 0.57, 3.22, 0.0065, 0.058, -0.018],
  ]) {
    const arc = (t) => start + (end - start) * t
    brush.grid(
      loose,
      3,
      21,
      (u, t) => {
        const { p, side, normal, radius } = section(arc(t))
        const a = angle + 1.17 * arc(t)
        const wave = Math.sin(Math.PI * t)
        const r = radius + peel * wave ** 1.6
        const across = width * wave ** 0.84 * (2 * u - 1)
        return p
          .clone()
          .addScaledVector(side, r * Math.cos(a) - across * Math.sin(a))
          .addScaledVector(normal, 0.71 * r * Math.sin(a) + across * Math.cos(a))
          .add(new Vector3(-0.045 * t * t, drop * t * t, -0.025 * t * t))
          .toArray()
      },
      1,
      1.06,
      96 + Math.round(10 * start),
      arc,
    )
  }
}
