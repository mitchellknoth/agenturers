// A stroke is a cubic centreline with asymmetric pressure and a highlighted
// edge. Adjacent strokes share one indexed mesh and one vertex-colour material.
import { BufferGeometry, Float32BufferAttribute } from 'three'

const sweep = [
  [-0.98, -0.19, -0.57, 0.64, 0.48, 0.86, 1.02, 0.13, 0.15],
  [-0.85, -0.05, -0.35, 0.82, 0.39, 0.88, 0.82, 0.44, 0.026],
  [-0.34, 0.45, 0.08, 0.72, 0.67, 0.63, 1.1, 0.05, 0.036],
]
const brand = [
  [-0.46, -0.23, -0.62, 0.15, -0.22, 0.56, 0.43, 0.62, 0.095],
  [-0.27, -0.48, 0.04, -0.38, 0.39, 0.01, 0.44, 0.52, 0.12],
  [-0.51, -0.29, -0.31, -0.09, 0.08, -0.07, 0.41, 0.28, 0.042],
  [-0.31, -0.38, -0.13, -0.38, 0.21, -0.14, 0.3, 0.02, 0.023],
]
const spell = [
  [-0.65, -0.35, -0.36, 0.48, 0.23, 0.62, 0.64, 0.15, 0.1],
  [-0.48, -0.42, 0.15, -0.56, 0.48, -0.13, 0.43, 0.32, 0.083],
  [-0.29, -0.36, -0.14, -0.06, 0.12, 0.17, 0.38, 0.27, 0.044],
]
const rend = [
  [-0.94, 0.42, -0.36, 0.53, 0.03, 0.23, 0.88, -0.42, 0.145],
  [-0.74, 0.56, -0.35, 0.62, 0.16, 0.31, 0.59, -0.11, 0.04],
  [-0.69, 0.12, -0.19, 0.26, 0.28, -0.06, 0.73, -0.49, 0.069],
]
const contact = [
  [-0.83, -0.19, -0.51, -0.13, -0.24, 0.03, 0.11, 0.035, 0.105],
  [-0.23, -0.09, 0.11, 0.06, 0.45, 0.23, 0.95, 0.22, 0.08],
  [0.04, 0.015, 0.29, 0.08, 0.46, 0.4, 0.5, 0.55, 0.043],
  [0.12, 0.025, 0.34, -0.005, 0.52, -0.2, 0.72, -0.26, 0.034],
  [-0.47, -0.07, -0.28, -0.04, -0.18, 0.19, -0.28, 0.38, 0.027],
  [0.65, 0.36, 0.79, 0.4, 0.94, 0.39, 1.09, 0.36, 0.02],
]
const designs = { sweep, brand, spell, rend, contact }

export function brushGeometry(design) {
  const positions = [],
    colors = [],
    indices = []
  const steps = 18
  for (const [x0, y0, x1, y1, x2, y2, x3, y3, width] of designs[design]) {
    const base = positions.length / 3
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        s = 1 - t
      const x = s * s * s * x0 + 3 * s * s * t * x1 + 3 * s * t * t * x2 + t * t * t * x3
      const y = s * s * s * y0 + 3 * s * s * t * y1 + 3 * s * t * t * y2 + t * t * t * y3
      const dx = s * s * (x1 - x0) + 2 * s * t * (x2 - x1) + t * t * (x3 - x2)
      const dy = s * s * (y1 - y0) + 2 * s * t * (y2 - y1) + t * t * (y3 - y2)
      const pressure = Math.sin(Math.PI * t) ** 0.83 * (0.6 + 0.75 * t) * width
      const normal = pressure / Math.hypot(dx, dy)
      const z = 0.045 * Math.sin(t * Math.PI)
      for (const edge of [-1, 0.32, 0.6, 1]) {
        positions.push(x - dy * normal * edge, y + dx * normal * edge, z)
      }
      // A thin paper-white ridge and softer coloured fringe survive daylight.
      colors.push(0.44, 0.34, 0.38, 0.32, 0.94, 0.9, 0.92, 0.97, 1, 1, 1, 1, 0.73, 0.67, 0.71, 0.28)
      if (i === steps) continue
      const k = base + 4 * i
      for (let j = 0; j < 3; j++)
        indices.push(k + j, k + j + 1, k + j + 4, k + j + 1, k + j + 5, k + j + 4)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new Float32BufferAttribute(colors, 4))
  g.setIndex(indices)
  return g
}
