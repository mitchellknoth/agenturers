import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { Texture, TextureLoader } from 'three'
import { battleReadings, readings } from './battle-scenes.mjs'
import { dialogueShot } from './dialogue-stage.mjs'

// Load the real court in Node. Only the three WebP backdrops need a browser.
async function court(t) {
  t.mock.method(TextureLoader.prototype, 'load', () => new Texture())
  const hooks = registerHooks({
    load(url, context, next) {
      if (url.endsWith('.webp')) return { format: 'module', source: 'export default ""', shortCircuit: true }
      return next(url, context)
    },
  })
  try {
    const { townStage } = await import('./town-stage.mjs')
    const stage = townStage()
    t.after(() => stage.clear())
    return stage
  } finally {
    hooks.deregister()
  }
}

test('a recorded Mark keeps the eye light, the next line clears it and the ford has its own reflection', async t => {
  const stage = await court(t)
  let light
  const renderer = {
    domElement: { height: 720 },
    render(scene) {
      scene.traverseVisible(mesh => {
        if (mesh.name !== 'facePaint') return
        mesh.onBeforeRender()
        light = mesh.material.uniforms.riverLight.value
      })
    },
  }
  const goldveil = battleReadings('Goldveil')
  const mark = goldveil[readings.indexOf('mark')]
  const rest = goldveil[readings.indexOf('rest')]
  function draw(line, ms) {
    const shot = dialogueShot(line, undefined, 1, true)
    shot.frame(0, false, 1280, 720)
    light = undefined
    stage.draw(renderer, shot.frame(ms, false, 1280, 720), 16 / 9, 0)
    return light
  }
  stage.open({ row: 4, lines: [mark, rest] })
  assert.ok(draw(mark, 160) > 0.9, 'the catchlight reaches the iris shader')
  assert.equal(draw(mark, (mark.change + 0.24) * 1000), 0, 'the eyes close')
  assert.ok(draw(mark, 160) > 0.9)
  assert.equal(draw(rest, 160), 0, 'next line')
  stage.open({ row: 3, cast: ['Goldveil'], lines: [rest] })
  assert.ok(draw(rest, 300) > 0.99, 'firefly')
  stage.open({ row: 4, lines: [rest] })
  assert.equal(draw(rest, 300), 0, 'return to court')
})
