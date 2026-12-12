export const towns = [
  { name: 'Cinderwatch', x: 0, z: 0 },
  { name: "Wayfarer's Rest", x: -40, z: -32 },
  { name: 'Dawnpost', x: 40, z: 32 },
]
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const townAt = (p) => towns.find((town) => distance(p, town) <= 6)
export const refuge = (p) => towns.reduce((a, b) => (distance(p, a) <= distance(p, b) ? a : b))
