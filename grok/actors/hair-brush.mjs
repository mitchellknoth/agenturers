// A cambered sheet of hair, painted in the mesh's existing vertex colors.
// Samples are shared by its width, edge ink and broken reflection stroke.
import * as T from 'three'

export function hairBrush(w, light) {
  const bright = new T.Color(light),
    root = new T.Color(0x191423)
  return function ribbon(parent, path, width, color, glint = false, forward = false) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
    const rows = path.length > 7 ? 13 : width < 0.015 ? 7 : 9
    const frames = Array.from({ length: rows + 1 }, (_, j) => {
      const t = j / rows,
        p = curve.getPoint(t)
      // For long sections, keep the frame facing out from the shoulder.
      const surface = new T.Vector3(p.x, Math.max(-0.08, p.y - 0.12) * 0.74, p.z + 0.014).normalize()
      if (forward) surface.lerp(new T.Vector3(0, 0, 1), 0.8).normalize()
      const tangent = curve.getTangent(t)
      const across = tangent.clone().cross(surface).normalize()
      const normal = across.clone().cross(tangent).normalize()
      const radius = width * (0.14 + 0.99 * Math.sin(Math.PI * t ** 0.78) ** 0.68) * (1 - t ** 2.2)
      const band = Math.exp(-(((p.y - 0.249 + 0.1 * p.x + 0.04 * p.z) / 0.078) ** 2))
      return { p, across, normal, radius, band }
    })
    const point = (frame, u, raise = 0) => {
      const { p, across, normal, radius } = frame
      return p
        .clone()
        .addScaledVector(across, u * radius)
        .addScaledVector(normal, raise + radius * (0.095 * (1 - u * u) - 0.08 * u))
        .toArray()
    }
    const base = new T.Color(color),
      tint = new T.Color()
    w.shell(
      parent,
      (u, t) => {
        const frame = frames[Math.round(t * rows)]
        const edge = Math.max(0, (u - 0.73) / 0.27)
        return tint
          .copy(base)
          .lerp(root, 0.4 * (1 - t) ** 4 + 0.64 * edge)
          .lerp(
            bright,
            (0.025 + 0.54 * frame.band) * (1 - 0.81 * u) * (0.42 + 0.58 * Math.sin(Math.PI * t)),
          )
          .getHex()
      },
      width < 0.025 ? 1 : 3,
      rows,
      (u, t) => point(frames[Math.round(t * rows)], 2 * u - 1),
      true,
    )
    // A tapered dark separation mark curves inside the silhouette. Vary
    // its length and position; at medium distance only the main edge remains.
    if (width > 0.027 && glint) {
      const start = 3,
        span = rows - 4
      w.shell(
        parent,
        tint.copy(base).lerp(root, 0.66).getHex(),
        1,
        span,
        (u, t) =>
          point(
            frames[start + Math.round(span * t)],
            0.51 + 0.22 * t + u * 0.045 * Math.sin(Math.PI * t),
            0.0013,
          ),
        true,
      )
    }
    // A broken, lens-shaped glint across a few grouped locks. Interpolate
    // within the sampled segment so it follows the same surface at any bend.
    if (glint && width > 0.027) {
      const j = frames.reduce((best, f, k) => (f.band > frames[best].band ? k : best), 1)
      if (j > 0 && j < rows)
        w.shell(
          parent,
          tint.copy(base).lerp(bright, 0.55).getHex(),
          5,
          1,
          (u, v) => {
            const cross = -0.75 + u * 0.86
            const a = point(frames[j - 1], cross, 0.002),
              b = point(frames[j], cross, 0.002)
            const f = 0.59 + 0.23 * u + v * 0.19 * Math.sin(Math.PI * u)
            return a.map((x, k) => x + (b[k] - x) * f)
          },
          true,
        )
    }
    if (!glint) return
    // Sample the same frame rows as the underlying sheet to avoid coplanar flicker.
    const start = 2,
      span = Math.min(6, rows - start)
    w.shell(
      parent,
      tint.copy(base).lerp(bright, 0.61).getHex(),
      1,
      span,
      (u, t) =>
        point(
          frames[start + Math.round(span * t)],
          -0.53 + 0.13 * t + 0.21 * u * Math.sin(Math.PI * t),
          0.0016,
        ),
      true,
    )
  }
}
