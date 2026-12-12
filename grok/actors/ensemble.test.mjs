import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { fieldOfView } from '../framing.mjs'
import { partyPortrait } from '../lenses.mjs'
import { pilots } from '../pilots.mjs'

// The arm position only depends on pilot and seat. Project each rig once
// per seat, then test every legal pair of neighbors without assembling
// thousands of redundant lineups. Include independent breathing phases.
for (const count of [2, 3, 4]) {
  test(`each ${count}-person lineup leaves a break between sleeves in the front photo`, (t) => {
    checkSleeves(t, count)
  })
}

function checkSleeves(t, count) {
  t.mock.method(Math, 'random', () => 0)
  const width = 320,
    height = 568
  const { distance, center, zoom, offsets } = partyPortrait(count, width, height)
  const camera = new PerspectiveCamera(fieldOfView, width / height, 0.08, 300)
  camera.position.set(0, center, distance)
  camera.zoom = zoom
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const clip = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const m = new Matrix4(),
    p = new Vector3()
  const seats = offsets.map(() => [])
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    const { root } = actor
    try {
      const parts = []
      for (const side of [-1, 1]) {
        root.getObjectByName('grip' + side).visible = false
        root.getObjectByName('arm' + side).traverseVisible((mesh) => {
          if (mesh.isMesh) parts.push(mesh)
        })
      }
      for (const [seat, { x, z, yaw }] of offsets.entries()) {
        const left = new Float32Array(height).fill(Infinity)
        const right = new Float32Array(height).fill(-Infinity)
        root.position.set(x, 0.1, z)
        root.rotation.y = yaw
        for (let frame = 0; frame < 8; frame++) {
          actor.update(frame ? 1.104 : 0)
          actor.poseForRoster(seat, count)
          root.updateMatrixWorld(true)
          for (const mesh of parts) {
            m.multiplyMatrices(clip, mesh.matrixWorld)
            for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
              mesh.getVertexPosition(i, p).applyMatrix4(m)
              const col = (width * (1 + p.x)) / 2
              const y = Math.round((height * (1 - p.y)) / 2)
              for (let row = y - 1; row <= y + 1; row++) {
                left[row] = Math.min(left[row], col)
                right[row] = Math.max(right[row], col)
              }
            }
          }
        }
        assert.ok(left.some(Number.isFinite), name + ' must have visible arms')
        seats[seat].push({ name, left, right })
      }
    } finally {
      actor.dispose()
    }
  }
  const order = offsets.map((_, i) => i).sort((a, b) => offsets[a].x - offsets[b].x)
  for (let i = 1; i < order.length; i++) {
    for (const a of seats[order[i - 1]])
      for (const b of seats[order[i]]) {
        if (a.name === b.name) continue
        let gap = Infinity
        for (let y = 0; y < height; y++) gap = Math.min(gap, b.left[y] - a.right[y])
        // Leave a full CSS pixel even on the narrowest portrait. A positive
        // fraction can disappear once both sleeves are antialiased.
        assert.ok(gap >= 1 && Number.isFinite(gap), a.name + ' / ' + b.name + ' sleeve gap ' + gap)
      }
  }
}
