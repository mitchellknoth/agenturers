import { Raycaster, Vector3 } from 'three'
import { onFace } from './eye-probe.mjs'
import { createActor } from '../actors.mjs'
import { gazeTravel } from './eyes.mjs'
import { pilots } from '../pilots.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'

test('each pilot has a distinct eyelid contour and both reflections clear the hair', () => {
  const shapes = new Set()
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      actor.update(0)
      actor.poseForRoster()
      actor.root.updateMatrixWorld(true)
      const face = actor.root.getObjectByName('facePaint')
      const { eyeShape, glints } = face.material.uniforms
      shapes.add(eyeShape.value.toArray().join(','))
      const hair = ['looseHair', 'hairCrown']
        .map((k) => actor.root.getObjectByName(k))
        .filter(Boolean)
      const { x, y, z, w } = glints.value
      for (const [u, v] of [
        [x, y],
        [z, w],
      ]) {
        for (const angle of [-30, -15, 0, 15, 30]) {
          const a = (angle * Math.PI) / 180
          const view = new Vector3(Math.sin(a), 0, Math.cos(a)).transformDirection(face.matrixWorld)
          const origin = onFace(face, u + gazeTravel * Math.sin(a), v)
          const hits = new Raycaster(origin, view).intersectObjects(hair, false)
          assert.equal(hits.length, 0, `${name} reflection at ${angle}°`)
        }
      }
    } finally {
      actor.dispose()
    }
  }
  assert.equal(shapes.size, pilots.length)
})
