import * as T from 'three'
import { backdrop } from './backdrop.mjs'
import valley from './art/valley.webp'
import { blossomDrift, meadow } from './meadow.mjs'

// The roster faces one side of the valley. Place the distant matte at
// the far plane and let the physical terrace and people write real depth.
export function overlook(stone, rand) {
  const group = new T.Group()
  const time = { value: 0 }
  const view = backdrop(valley)
  group.add(view.mesh)

  const path = new T.Mesh(
    new T.PlaneGeometry(11, 10),
    new T.MeshStandardMaterial({
      color: 0xc9b9a9,
      map: stone,
      bumpMap: stone,
      bumpScale: 0.006,
      roughness: 0.79,
    }),
  )
  const uv = path.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.4, uv.getY(i) * 3.1)
  path.rotation.x = -Math.PI / 2
  path.position.set(0, 0.099, 1.98)
  path.receiveShadow = true
  // The back row's feet remain visible beside a solo foreground pilot.
  // Share the paving and the existing contact shadows on the raised tier.
  const step = new T.Mesh(new T.BoxGeometry(3.2, 1, 1.4), path.material)
  step.receiveShadow = true
  group.add(path, step)
  const petals = blossomDrift(rand)
  group.add(meadow(time, rand), petals.root)
  return {
    root: group,
    frame(camera, dt, detail, rise = 0) {
      step.visible = rise > 0
      if (step.visible) {
        step.scale.y = rise
        step.position.set(0, path.position.y + rise / 2, -1.22)
      }
      time.value = dt ? time.value + dt : 0
      petals.root.visible = detail !== 'face'
      if (petals.root.visible) petals.animate(time.value)
      const blur =
        detail === 'face' ? 3.35 : detail === 'outfit' ? 2.6 : detail === 'full' ? 1.92 : 1.23
      return view.frame(camera, blur)
    },
  }
}
