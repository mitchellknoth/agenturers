import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { dialogueShot } from '../dialogue-stage.mjs'
import { deformed, crosses } from './clearance-probe.mjs'
import { townStory } from '../town-stories.mjs'

test('Goldveil leaves both profiles open during her spoken close-up', (t) => {
  t.mock.method(Math, 'random', () => 0.42)
  const actor = createActor('ranger', 'Goldveil')
  t.after(() => actor.dispose())
  const head = actor.root.getObjectByName('head')
  const face = head.getObjectByName('facePaint')
  const hair = ['looseHair', 'hairCrown'].map((name) => head.getObjectByName(name))
  const { lines } = townStory({ town: "Wayfarer's Rest", self: { hp: 90 } })
  const line = lines.find((line) => line.speaker === 'Goldveil' && line.close)
  const shot = dialogueShot(line, 'Pathfinder', 1)
  const ray = new Raycaster()
  // Start at the actual moving skin, including lip corners and lower lip.
  const marks = [
    [0.078, 0.064],
    [0.056, 0.064],
    [0, 0],
    [0.022, -0.055],
    [0, -0.055],
    [0.036, -0.061],
    [0, -0.08],
  ]
  for (let frame = 0; frame <= 54; frame++) {
    const pose = shot.frame((frame * 1000) / 30, false, 1280, 720)
    actor.update(1 / 30)
    actor.poseForRoster(undefined, 2, pose.mark('Goldveil').acting)
    if (frame % 6) continue
    head.updateWorldMatrix(true, true)
    const cheeks = deformed(face).filter(
      ({ box }) => box.max.y < 0.078 && box.min.y > -0.134 && box.min.z > 0.045,
    )
    const toSkin = new Matrix4().copy(face.matrixWorld).invert().multiply(hair[0].matrixWorld)
    assert.ok(
      cheeks.length && !crosses(deformed(hair[0]), cheeks, toSkin),
      'cheek at frame ' + frame,
    )
    for (const side of [-1, 1])
      for (const [x, y] of marks) {
        ray.set(
          head.localToWorld(new Vector3(side * x, y, 1)),
          new Vector3(0, 0, -1).transformDirection(head.matrixWorld),
        )
        const [skin] = ray.intersectObject(face, false)
        assert.ok(skin)
        for (let degrees = 75; degrees <= 90; degrees += 3) {
          const angle = (side * degrees * Math.PI) / 180
          ray.set(
            skin.point,
            new Vector3(Math.sin(angle), 0, Math.cos(angle)).transformDirection(head.matrixWorld),
          )
          assert.equal(
            ray.intersectObjects(hair, false).length,
            0,
            [frame, side, x, y, degrees].join(', '),
          )
        }
      }
  }
})
