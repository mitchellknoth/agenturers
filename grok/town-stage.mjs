import * as T from 'three'
import { createActor } from './actors.mjs'
import { backdrop } from './backdrop.mjs'
import { fieldOfView } from './framing.mjs'
import { pilots } from './pilots.mjs'
import courts from './art/courts.webp'

// Dawn in the drill yard, midday at the lodge, sunset at the bell.
const lights = [
  { rim: 0xffc57e, fill: 0xffebe2, sky: 0xd6e4ff, ground: 0xbe8b71, anchor: 0.36 },
  { rim: 0xe5faff, fill: 0xfff4df, sky: 0xbdeaff, ground: 0x81b09b, anchor: 0.28 },
  { rim: 0xff9864, fill: 0xffe1ca, sky: 0xdbb8ef, ground: 0xac7893, anchor: 0.5 },
]

// Use the world's WebGL context. Only the two actors in the scene
// need a second rig, with their own grip, gaze and drape state.
export function townStage() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(fieldOfView, 1, 0.08, 30)
  const view = backdrop(courts, lights.length)
  const rim = new T.DirectionalLight(0xffffff, 3.25)
  const fill = new T.DirectionalLight(0xffffff, 1.58)
  const ambient = new T.HemisphereLight(0xffffff, 0xffffff, 1.64)
  scene.add(rim, fill, ambient, view.mesh)
  const cast = new Map()
  let row
  function clear() {
    for (const a of cast.values()) a.dispose()
    cast.clear()
    row = undefined
  }
  function open(story) {
    if (row === story.row) return
    clear()
    row = story.row
    const light = lights[row]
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
      if (shot.close) view.frame(camera, 2.21, row, 0.5 - shot.close * 0.43, 0.79)
      else view.frame(camera, 1.62, row, lights[row].anchor)
      for (const [name, a] of cast) {
        const mark = shot.mark(name)
        a.root.visible = !!mark
        if (!mark) continue
        a.root.position.set(mark.x, 0.1, mark.z)
        a.root.rotation.y = mark.yaw
        a.update(dt)
        a.poseForRoster(undefined, cast.size, mark.acting)
      }
      renderer.render(scene, camera)
    },
  }
}
