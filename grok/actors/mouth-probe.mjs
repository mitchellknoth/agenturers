// Render stressed sounds on the same curved, lit head used by the actor.
// Inspect the contour after the jaw morph and the pigment have combined.
import { scoreLine, performanceAt } from './diction.mjs'
import { onFace } from './eye-probe.mjs'

function contour(data, recolored, cx, cy, width) {
  // Only recolor the skin. Pixels inside the opening, including the
  // tongue and teeth, should be untouched regardless of complexion.
  const attenuation = (x, y) => {
    const i = 4 * (width * (cy + y) + cx + x) + 1
    return Math.abs(data[i] - recolored[i])
  }
  const threshold = (attenuation(-72, 0) + attenuation(72, 0)) * 0.115
  const lip = []
  for (let x = -66; x <= 66; x++) {
    let top = -Infinity,
      bottom = Infinity
    for (let y = -34; y <= 34; y++) {
      if (attenuation(x, y) < threshold) {
        top = Math.max(top, y)
        bottom = Math.min(bottom, y)
      }
    }
    if (top >= bottom) lip.push({ x, top, height: top - bottom + 1 })
  }
  if (lip.length < 6) throw new Error('Mouth contour missing')
  // WebGL y increases upward. Average the sides so a tilted mouth
  // can still be round even with one corner higher than the other.
  const at = (f) => lip[Math.round((lip.length - 1) * f)]
  const middle = at(0.5),
    left = at(0.18),
    right = at(0.82)
  return {
    width: lip.at(-1).x - lip[0].x + 1,
    height: middle.height,
    arc: middle.top - (left.top + right.top) / 2,
    flanks: (left.height + right.height) / 2,
  }
}

export function sampleMouth(actor, face, name, camera, pixels, width, height) {
  const part = actor.root.getObjectByName('facePaint')
  const y = camera.position.y
  camera.position.y = -0.082
  camera.updateMatrixWorld()
  const samples = {}
  actor.update(0)
  for (const mood of ['grin', 'concern', 'alert']) {
    const shapes = {}
    samples[mood] = shapes
    for (const sound of ['m', 'a', 'o', 'u', 'i']) {
      const line = scoreLine(name, mood, 'One.', sound.toUpperCase(), { wait: 0.4 })
      const pose = performanceAt(line, line.keys.find((k) => k.sound === sound).at)
      actor.poseForRoster(undefined, 2, pose)
      part.onBeforeRender()
      face.morphTargetInfluences = part.morphTargetInfluences.slice()
      face.material.uniformsNeedUpdate = true
      const p = onFace(face, 0.5, 0.84).project(camera)
      const cx = Math.round(((p.x + 1) * width) / 2),
        cy = Math.round(((p.y + 1) * height) / 2)
      const data = pixels()
      const color = face.material.uniforms.skin.value,
        green = color.g
      color.g = 0
      face.material.uniformsNeedUpdate = true
      const recolored = pixels()
      color.g = green
      shapes[sound] = contour(data, recolored, cx, cy, width)
    }
  }
  camera.position.y = y
  camera.updateMatrixWorld()
  return samples
}
