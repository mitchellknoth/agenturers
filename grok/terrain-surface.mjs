import { towns } from './settlements.mjs'

// PlaneGeometry divides each grid square along the upper-right/lower-left diagonal.
export const terrainWidth = 250
export const terrainSteps = 148
const stride = terrainSteps + 1
const cell = terrainWidth / terrainSteps
const heights = new Float32Array(stride * stride)
for (let j = 0; j < stride; j++) {
  for (let i = 0; i < stride; i++) {
    const x = i * cell - terrainWidth / 2,
      z = j * cell - terrainWidth / 2
    heights[j * stride + i] =
      Math.min(1, Math.max(0, (Math.hypot(x, z) - 6) / 18)) *
      (1.7 * Math.sin(0.102 * x) * Math.cos(0.131 * z) +
        0.35 * Math.sin(0.4 * z + 0.18 * x) +
        0.24 * Math.cos(0.57 * x - 0.35 * z))
  }
}

// Cut level terraces into the two hills. Read the original height at
// each center first. Feet, prop foundations and the rendered grid all
// use the same triangles, even where paving blends into the hill.
for (const { x, z } of towns) {
  const height = elevation(x, z)
  for (let j = 0; j < stride; j++) {
    for (let i = 0; i < stride; i++) {
      const distance = Math.hypot(i * cell - terrainWidth / 2 - x, j * cell - terrainWidth / 2 - z)
      if (distance >= 20) continue
      const t = Math.max(0, (distance - 11) / 9)
      const fade = t * t * (3 - 2 * t)
      const k = j * stride + i
      heights[k] = height + (heights[k] - height) * fade
    }
  }
}

export function elevation(x, z) {
  const u = Math.max(0, Math.min(terrainSteps, (x + terrainWidth / 2) / cell))
  const v = Math.max(0, Math.min(terrainSteps, (z + terrainWidth / 2) / cell))
  const i = Math.min(Math.floor(u), terrainSteps - 1),
    j = Math.min(Math.floor(v), terrainSteps - 1)
  const a = j * stride + i,
    dx = u - i,
    dz = v - j
  if (dx + dz <= 1)
    return heights[a] * (1 - dx - dz) + heights[a + 1] * dx + heights[a + stride] * dz
  return (
    heights[a + stride + 1] * (dx + dz - 1) +
    heights[a + 1] * (1 - dz) +
    heights[a + stride] * (1 - dx)
  )
}
