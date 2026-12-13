// Executed in a real WebGL context by eye-proof.py. Render the actual
// curved head alone, so no glint or strand from the hair can mask a failure.
import * as T from 'three'
import { createActor } from './actors.mjs'
import { pilots } from './pilots.mjs'
import { onFace } from './actors/eye-probe.mjs'
import { sampleMouth } from './actors/mouth-probe.mjs'
import { loadFacePaint } from './actors/face-paint.mjs'
import paint from './art/faces.webp'

const width = 392,
  height = 336
const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
renderer.setSize(width, height)
const gl = renderer.getContext()
const camera = new T.OrthographicCamera(-0.165, 0.165, 0.14, -0.14, 0.01, 15)
camera.position.set(0, 0.054, 3)
camera.updateMatrixWorld()
const scene = new T.Scene()
const key = new T.DirectionalLight(0xffefdb, 2.4)
key.position.set(-2, 4, 3)
scene.add(new T.HemisphereLight(0xfff6ee, 0xb6bde2, 1.7), key)

function pixels() {
  renderer.render(scene, camera)
  const data = new Uint8Array(width * height * 4)
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data)
  return data
}

// Measure the contrast of the reflection against its immediate surroundings.
// WebGL's readPixels and the projected NDC position both start at the bottom.
function contrast(data, point) {
  const x = Math.round(((point.x + 1) * width) / 2),
    y = Math.round(((point.y + 1) * height) / 2)
  let peak = 0,
    ring = 0,
    count = 0
  for (let j = -10; j <= 10; j++)
    for (let i = -10; i <= 10; i++) {
      const d = i * i + j * j
      const k = 4 * ((y + j) * width + x + i)
      const l = data[k] * 0.26 + data[k + 1] * 0.58 + data[k + 2] * 0.16
      if (d <= 16) peak = Math.max(peak, l)
      if (d >= 49 && d <= 100) {
        ring += l
        count++
      }
    }
  return Math.round(peak - ring / count)
}

function sample({ name, role }, painted) {
  const actor = createActor(role, name)
  const part = actor.root.getObjectByName('facePaint')
  const face = new T.Mesh(part.geometry, part.material)
  const { openLid, glints, irisLight, irisHue, hasPaint } = face.material.uniforms
  if (hasPaint.value !== painted) throw new Error('Unexpected paint state')
  scene.add(face)
  const { x, y, z, w } = glints.value
  const points = [onFace(face, x, y).project(camera), onFace(face, z, w).project(camera)]
  const hue = irisHue.value.clone(),
    light = irisLight.value.clone()
  const frames = []
  for (const aperture of [1, 0.68, 0.45, 0.08]) {
    openLid.value = aperture
    const original = pixels()
    // Deliberately recolor only the two irises. A closed lid must block
    // every change. Each half of the frame measures one eye independently.
    irisHue.value.setHex(0x00ff00)
    irisLight.value.setHex(0xff00ff)
    face.material.uniformsNeedUpdate = true
    const repainted = pixels()
    const change = [0, 0]
    for (let i = 0; i < original.length; i += 4) {
      const side = (i / 4) % width < width / 2 ? 0 : 1
      for (let j = i; j < i + 3; j++) change[side] += Math.abs(original[j] - repainted[j])
    }
    frames.push({ change, light: points.map((p) => contrast(original, p)) })
    irisLight.value.copy(light)
    irisHue.value.copy(hue)
    face.material.uniformsNeedUpdate = true
  }
  const mouth = painted && sampleMouth(actor, face, name, camera, pixels, width, height)
  scene.remove(face)
  actor.dispose()
  return { name, painted, frames, mouth }
}

async function run() {
  const unpainted = pilots.map((p) => sample(p, false))
  await new Promise((resolve) => loadFacePaint(paint, resolve))
  return [...unpainted, ...pilots.map((p) => sample(p, true))]
}
window.inspectEyes = run()
