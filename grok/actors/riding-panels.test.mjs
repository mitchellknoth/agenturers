import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Color, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'

// Read the centres of the actual bound edge, across the flap or down the stripe.
// Sample the rendered batch so a detached or partially buried facing fails too.
function boundEdge(hip, dye) {
  const samples = []
  const color = new Color()
  for (const mesh of hip.children.filter((child) => child.isMesh)) {
    const { color: colors, position } = mesh.geometry.attributes
    if (!colors) continue
    for (let i = 0; i < colors.count; i += 3) {
      if (color.fromBufferAttribute(colors, i).getHex() !== dye) continue
      const center = new Vector3()
      for (let j = 0; j < 3; j++) center.add(new Vector3().fromBufferAttribute(position, i + j))
      samples.push(center.divideScalar(3))
    }
  }
  assert.ok(samples.length >= 12, 'missing bound edge on the trouser leg')
  return samples.filter((_, i) => i % 3 === 0)
}

for (const [name, side, dyes] of [
  ['Marshal', -1, [0xc5a780, 0x683a43]],
  ['Ironwright', 1, [0x807562, 0x58535a]],
]) {
  test(name + ' lower facing clears the knees and trousers through ready, Rest and sprint', (t) => {
    t.mock.method(Math, 'random', () => 0.25)
    const actor = createActor('warden', name)
    try {
      const bone = (key) => actor.root.getObjectByName(key)
      const hip = bone('hip' + side)
      const samples = dyes.flatMap((dye) => boundEdge(hip, dye))
      const blockers = ['hip-1', 'hip1', 'knee-1', 'knee1', 'body'].flatMap((key) =>
        bone(key).children.filter((child) => child.isMesh),
      )
      blockers.push(bone('panels'))
      const ray = new Raycaster()
      const end = new Vector3(),
        start = new Vector3(),
        outward = new Vector3()
      for (const [mode, frames] of [
        ['ready', 120],
        ['rest', 65],
        ['sprint', 120],
      ]) {
        if (mode === 'rest') actor.play('rest')
        for (let i = 0; i < frames; i++) {
          const sprint = mode === 'sprint'
          actor.update(1 / 60, sprint, sprint ? 16 / 60 : 0, !sprint)
          actor.root.updateMatrixWorld(true)
          for (const sample of samples) {
            outward.set(sample.x, 0, sample.z).normalize()
            hip.localToWorld(start.copy(sample).addScaledVector(outward, 0.035))
            hip.localToWorld(end.copy(sample))
            ray.set(start, outward.subVectors(end, start).normalize())
            ray.far = start.distanceTo(end) - 0.00015
            // The gold stripe intentionally crosses its own bound hem.
            const hit = ray.intersectObjects(blockers, false).find(({ object, face }) => {
              const colors = object.geometry.attributes.color
              return (
                object.parent !== hip ||
                !colors ||
                !dyes.includes(new Color().fromBufferAttribute(colors, face.a).getHex())
              )
            })
            assert.ok(!hit, mode + ' frame ' + i + ' occluded by ' + hit?.object.parent.name)
          }
        }
      }
    } finally {
      actor.dispose()
    }
  })
}
