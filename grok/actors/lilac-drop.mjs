import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import cut from './rune-drop.json' with { type: 'json' }

// One drop from Blender, in tenths of a millimeter. Keep the creases
// flat and mirror the winding so the light catches the same outer faces.
const paint = cut.palette.map((hex) => new Color('#' + hex))

export function lilacDrop(w, head, side) {
  const positions = []
  const colors = []
  for (const [a, b, c, tone] of cut.facets) {
    for (const i of side > 0 ? [a, b, c] : [a, c, b]) {
      const [x, y, z] = cut.points[i]
      positions.push((side * x) / 10000, y / 10000, z / 10000)
      paint[tone].toArray(colors, colors.length)
    }
  }
  const drop = new BufferGeometry()
  drop.setAttribute('position', new Float32BufferAttribute(positions, 3))
  drop.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return w.add(head, drop, 0xffffff, [side * 0.172, 0.01, 0.015], [1, 1, 1], [0, side * 0.48, 0])
}
