import assert from 'node:assert/strict'
import test from 'node:test'
import { createActor } from '../actors.mjs'
import { dialogueShot } from '../dialogue-stage.mjs'
import { pilots } from '../pilots.mjs'
import { townStory } from '../town-stories.mjs'

function listener(t, town) {
  const { lines } = townStory({ town, self: { hp: 10 } })
  const name = lines.at(-2).speaker
  const actor = createActor(pilots.find((pilot) => pilot.name === name).role, name)
  t.after(() => actor.dispose())
  const shot = dialogueShot(lines.at(-1), name, -1)
  const face = actor.root.getObjectByName('facePaint')
  return (time, reduced = false) => {
    const mark = shot.frame(time, reduced, 390, 844).mark(name)
    actor.root.rotation.y = mark.yaw
    // Hold the idle phase constant so breathing cannot mask a pose drift.
    actor.update(0)
    actor.poseForRoster(undefined, 2, Object.freeze(mark.acting))
    face.onBeforeRender()
    const { feeling, lowerGaze, vowel, openLid } = face.material.uniforms
    assert.equal(vowel.value.x, 0)
    assert.equal(face.morphTargetInfluences[3], 0)
    if (reduced) assert.equal(openLid.value, 1)
    return {
      chest: actor.root.getObjectByName('chest').rotation.toArray(),
      head: actor.root.getObjectByName('head').rotation.toArray(),
      gaze: feeling.value.w,
      lower: lowerGaze.value,
      cue: mark.acting,
    }
  }
}

test('a smile draws the shoulder in while a quiet response folds forward and away', (t) => {
  const warm = listener(t, 'Cinderwatch')
  const quiet = listener(t, 'Dawnpost')
  const start = warm(0)
  const waiting = quiet(0)
  const smile = warm(3000)
  const pause = quiet(4100)
  assert.ok(smile.chest[2] < start.chest[2] - 0.06)
  assert.ok(pause.chest[2] > waiting.chest[2] + 0.015)
  assert.ok(pause.chest[0] > waiting.chest[0] + 0.055)
  assert.ok(smile.gaze > smile.cue.gaze)
  assert.ok(pause.gaze < pause.cue.gaze)
  assert.ok(pause.lower > pause.cue.lower)
})

test('a deliberate look away takes priority and still frames never accumulate rotation', (t) => {
  const caught = listener(t, "Wayfarer's Rest")
  caught(0)
  const aside = caught(3500)
  assert.ok(aside.gaze < 0)
  assert.equal(aside.gaze, aside.cue.gaze)
  assert.equal(aside.lower, aside.cue.lower)
  for (const sample of [caught, listener(t, 'Cinderwatch'), listener(t, 'Dawnpost')])
    assert.deepEqual(sample(4000, true), sample(8000, true))
})
