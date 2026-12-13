import * as T from 'three'
import { sigilApparition } from './actors/apparition.mjs'
import { createActor } from './actors.mjs'
import { backdrop } from './backdrop.mjs'
import { fieldOfView } from './framing.mjs'
import { pilots } from './pilots.mjs'
import { fireflies } from './fireflies.mjs'
import ford from './art/ford.webp'
import courts from './art/courts.webp'
import observatory from './art/observatory.webp'

// Dawn at the drill yard, noon at the lodge, the bell at sunset, the trail at dusk and the arena.
const lights = [
  { rim: 0xffc57e, fill: 0xffebe2, sky: 0xd6e4ff, ground: 0xbe8b71, anchor: 0.36 },
  { rim: 0xe5faff, fill: 0xfff4df, sky: 0xbdeaff, ground: 0x81b09b, anchor: 0.28 },
  { rim: 0xff9864, fill: 0xffe1ca, sky: 0xdbb8ef, ground: 0xac7893, anchor: 0.5 },
  { rim: 0xffca7b, fill: 0xffe9eb, sky: 0x9fc4ff, ground: 0x846e94, anchor: 0.5 },
  { rim: 0xffc77d, fill: 0xffeddf, sky: 0xd7e8ff, ground: 0x9a83a9, anchor: 0.42 },
]

// Share the world's WebGL context. Give each speaking pilot an independent
// pose while retaining the original geometry, materials and equipment.
export function townStage() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(fieldOfView, 1, 0.08, 30)
  const view = backdrop(courts, 3)
  let river, flies, terrace, apparition
  const rim = new T.DirectionalLight(0xffffff, 3.25)
  const fill = new T.DirectionalLight(0xffffff, 1.58)
  const ambient = new T.HemisphereLight(0xffffff, 0xffffff, 1.64)
  scene.add(rim, fill, ambient, view.mesh)
  const cast = new Map()
  let row
  function clear() {
    apparition?.clear()
    for (const a of cast.values()) a.dispose()
    cast.clear()
    row = undefined
  }
  function open(story) {
    if (row === story.row) return
    clear()
    row = story.row
    const light = lights[row]
    if (story.cast && !river) {
      river = backdrop(ford)
      flies = fireflies()
      scene.add(river.mesh, flies.mesh)
    }
    if (row === 4 && !terrace) {
      terrace = backdrop(observatory)
      scene.add(terrace.mesh)
    }
    if (terrace) terrace.mesh.visible = row === 4
    view.mesh.visible = row < 3
    if (river) river.mesh.visible = flies.mesh.visible = Boolean(story.cast)
    scene.background = new T.Color(light.sky)
    rim.color.set(light.rim)
    rim.position.set(row === 1 ? 7 : -7, 7, -5)
    fill.color.set(light.fill)
    fill.position.set(row === 1 ? -4 : 4, 6, 10)
    ambient.color.set(light.sky)
    ambient.groundColor.set(light.ground)
    for (const { speaker } of story.lines) {
      if (cast.has(speaker)) continue
      const { role } = pilots.find((p) => p.name === speaker)
      const actor = createActor(role, speaker)
      for (const side of [-1, 1]) actor.root.getObjectByName('grip' + side).visible = false
      cast.set(speaker, actor)
      scene.add(actor.root)
    }
  }
  return {
    open,
    clear,
    draw(renderer, shot, aspect, dt) {
      if (row === undefined) return
      camera.aspect = aspect
      camera.zoom = shot.zoom
      camera.position.set(0, shot.center, shot.distance)
      camera.updateProjectionMatrix()
      let glint
      if (row === 4) {
        terrace.frame(camera, shot.close ? 2.86 : 2.14, 0, lights[4].anchor)
      } else if (row === 3) {
        river.frame(camera, shot.close ? 1.98 : 1.22, 0, 0.5 - shot.close * 0.28)
        glint = flies.at(shot, renderer.domElement.height)
      } else if (shot.close) view.frame(camera, 2.21, row, 0.5 - shot.close * 0.43, 0.79)
      else view.frame(camera, 1.62, row, lights[row].anchor)
      for (const [name, a] of cast) {
        const mark = shot.mark(name)
        a.root.visible = !!mark
        if (!mark) continue
        a.root.position.set(mark.x, 0.1, mark.z)
        a.root.rotation.y = mark.yaw
        a.update(dt)
        // Only the ford supplies environmental reflections. Keep the
        // recorded pilot’s own catchlight in battle close-ups.
        if (row === 3) mark.acting.glint = glint
        a.poseForRoster(undefined, cast.size, mark.acting)
      }
      if (shot.sigil) apparition ??= sigilApparition(scene)
      apparition?.pose(shot.sigil)
      renderer.render(scene, camera)
    },
  }
}
