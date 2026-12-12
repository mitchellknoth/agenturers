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

// Radial scales of the flattened, twisting underlayer, in its moving frame.
function braidSection(t, angle) {
  const fan = Math.sin(Math.PI * t) * t
  const flute = 1 - .095 * Math.sin(Math.PI*t) * (.5+.5*Math.cos(4*angle-4*t))
  return [
    flute * (1 - fan * (0.52 + 0.26 * Math.sin(2 * angle + t * 3))),
    flute * (0.71 - 0.43 * fan),
  ]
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
      // The bound neck stays round. Below the clasp the braid fans into
      // a flattened, twisting underlayer, visible between the free locks.
      const [edge, depth] = braidSection(t, a)
      return p
        .clone()
        .addScaledVector(side, radius * edge * Math.cos(a))
        .addScaledVector(normal, depth * radius * Math.sin(a))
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
    [0.28, 0.96, -0.63, 0.028, 0.094, 0.093],
    [0.23, 0.84, 2.31, 0.018, 0.079, -0.072],
    [0.54, 0.98, 1.85, 0.012, 0.096, -0.043],
    [0.17, 0.57, 3.22, 0.0065, 0.058, -0.018],
  ]) {
    const arc = (t) => start + (end - start) * t
    brush.grid(
      loose,
      3,
      21,
      (u, t) => {
        const { p, side, normal, radius } = section(arc(t))
        const a = angle + 1.17 * arc(t) + .43 * Math.sin(Math.PI*t)
        const wave = Math.sin(Math.PI * t)
        const r = radius + peel * wave ** 1.6 * .72
        // Bury the root just inside the braid. The offset is gone by the
        // first fifth, leaving the free tip and its swing weights intact.
        const hold = Math.max(0, 1 - t / 0.19) ** 2
        const [edge, depth] = braidSection(arc(t), a)
        const radial = r + hold * (0.91 * radius * edge - r)
        const lateral = 0.71 * r + hold * (0.91 * radius * depth - 0.71 * r)
        const across = width * wave ** 1.10 * (2 * u - 1)
        return p
          .clone()
          .addScaledVector(side, radial * Math.cos(a) - across * Math.sin(a))
          .addScaledVector(normal, lateral * Math.sin(a) + across * Math.cos(a))
          .add(new Vector3(-0.045 * t * t, drop * t * t + .014 * Math.sin(2*Math.PI*t) * wave, -0.025 * t * t))
          .toArray()
      },
      1,
      1.06,
      96 + Math.round(10 * start),
      arc,
    )
  }
}
