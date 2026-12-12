import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Matrix4, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'
import { partyPortrait, portraitLens } from '../lenses.mjs'
import { fieldOfView } from '../framing.mjs'

test('selection and field share each pilot mesh but keep grip visibility and joint poses independent', () => {
  for (const { role, name } of pilots) {
    const preview = createActor(role, name)
    const field = createActor(role, name)
    try {
      const bone = (actor, id) => actor.root.getObjectByName(id)
      const fieldHead = bone(field, 'head')
      const initial = fieldHead.quaternion.clone()
      // Measure the sculpt in its neutral local frame. Hair and ornaments
      // extend beyond the crown and each pilot has a different chin.
      const face = bone(field, 'facePaint')
      // Three's culling box now includes the fully open jaw. Check the
      // original three reactions with the jaw at rest and leave the
      // shared geometry's culling margin intact.
      const bounds = new Box3().setFromBufferAttribute(face.geometry.attributes.position)
      for (const shape of face.geometry.morphAttributes.position) {
        if (shape.name !== 'speak') bounds.union(new Box3().setFromBufferAttribute(shape))
      }
      const scale = face.getWorldScale(new Vector3()).y
      const height = face.getWorldPosition(new Vector3()).y + bounds.max.y * scale
      const ratio = height / ((bounds.max.y - bounds.min.y) * scale)
      assert.ok(ratio >= 6.5 && ratio < 8, name)
      for (const side of [-1, 1]) {
        const grip = 'grip' + side
        bone(preview, grip).visible = false
        assert.ok(bone(field, grip).visible)
      }
      for (let turns = -4; turns <= 5; turns += 0.125) {
        preview.root.rotation.y = turns * Math.PI * 2
        preview.update(0)
        preview.poseForRoster()
        assert.ok(Math.abs(bone(preview, 'head').rotation.y) < 0.75, name)
        assert.ok(initial.equals(fieldHead.quaternion))
      }
      const gear = []
      for (const side of [-1, 1])
        bone(field, 'grip' + side).traverseVisible((n) => {
          if (n.isMesh) gear.push(n)
        })
      assert.ok(gear.length > 0, name)
      assert.equal(
        bone(field, 'head').children.find((c) => c.isMesh).geometry,
        bone(preview, 'head').children.find((c) => c.isMesh).geometry,
      )
    } finally {
      field.dispose()
      preview.dispose()
    }
  }
})

test('both boots remain planted while each pilot settles into the roster stance', () => {
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    try {
      const ankles = [-1, 1].map(s => actor.root.getObjectByName('ankle' + s))
      const plant = () => ankles.map(a => a.getWorldPosition(new Vector3()))
      actor.poseForRoster()
      const start = plant()
      for (let i = 0; i < 28; i++) {
        actor.update(0.13)
        actor.poseForRoster()
        for (const [k, foot] of plant().entries()) {
          assert.ok(Math.abs(foot.y - 0.115) < 0.001, name + ' heel height')
          assert.ok(foot.distanceTo(start[k]) < 0.001, name + ' foot drift')
        }
      }
      const mantle = actor.root.getObjectByName('mantle')
      const rotation = mantle.rotation.y
      actor.poseForRoster()
      assert.equal(mantle.rotation.y, rotation, 'resampling a still pose is idempotent')
      actor.update(0)
      for (const ankle of ankles) assert.equal(ankle.rotation.z, 0)
    } finally {
      actor.dispose()
    }
  }
})

test('the walking pilot swings the forward foot opposite its own shoulder', () => {
  const actor = createActor('warden', 'Marshal')
  try {
    const position = (name) => actor.root.getObjectByName(name).getWorldPosition(new Vector3())
    let samples = 0
    for (let i = 0; i < 120; i++) {
      actor.update(1 / 60, true, 2 / 60)
      const reach = position('ankle-1').z - position('ankle1').z
      if (Math.abs(reach) < 0.37) continue
      const swing = position('hand-1').z - position('hand1').z
      assert.ok(reach * swing < 0)
      samples++
    }
    assert.ok(samples > 20)
  } finally {
    actor.dispose()
  }
})

test('the pocket and hip gestures touch the belt while the other hand hangs free', () => {
  for (const [role, name, side, seat] of [
    ['warden', 'Ironwright', -1], ['ranger', 'Pathfinder', 1],
    ['warden', 'Ironwright', -1, 2], ['ranger', 'Pathfinder', 1, 0],
  ]) {
    const actor = createActor(role, name)
    try {
      const get = id => actor.root.getObjectByName(id)
      const chest = get('chest'), wrist = get('wrist' + side), belt = get('panels')
      const waistLayers = chest.children.filter(mesh => mesh.isMesh && mesh !== belt)
      const ray = new Raycaster()
      for (let frame = 0; frame < 12; frame++) {
        actor.update(0.17)
        actor.poseForRoster(seat, 4)
        actor.root.updateMatrixWorld(true)
        const freePalm = get('wrist' + -side).localToWorld(new Vector3(0, -0.286, 0.008))
        assert.ok(chest.worldToLocal(freePalm).y < -0.03, name + ' free hand')
        let nearest = Infinity, palmGap = Infinity
        for (const mesh of wrist.children.filter(part => part.isMesh)) {
          const position = mesh.geometry.attributes.position
          for (let i = 0; i < position.count; i++) {
            const tip = mesh.getVertexPosition(i, new Vector3())
            const pad = tip.y <= -0.34
            const palm = tip.y >= -0.295 && tip.y <= -0.273
            if (!pad && !palm) continue
            mesh.localToWorld(tip)
            const local = chest.worldToLocal(tip.clone())
            if (local.y < 0 || local.y > 0.105) continue
            const outside = chest.localToWorld(new Vector3(2 * local.x, local.y, 2 * local.z))
            ray.set(outside, tip.clone().sub(outside).normalize())
            const hit = ray.intersectObject(belt, false)[0]
            if (!hit) continue
            const gap = hit.distance - outside.distanceTo(tip)
            const layer = ray.intersectObjects(waistLayers, false)[0]
            if (layer) assert.ok(layer.distance >= outside.distanceTo(tip) - 0.002,
              name + ' resting hand sinks through the waist fittings')
            if (pad) nearest = Math.min(nearest, gap)
            if (palm) palmGap = Math.min(palmGap, gap)
          }
        }
        if (name === 'Pathfinder') assert.ok(palmGap >= -0.002 && palmGap < 0.03, 'hip palm')
        assert.ok(nearest >= -0.002 && nearest < 0.006, name + ' finger pad to belt: ' + nearest)
      }
    } finally {
      actor.dispose()
    }
  }
})

test('Marshal offers an open palm above his belt', () => {
  const actor = createActor('warden', 'Marshal')
  try {
    actor.poseForRoster()
    const chest = actor.root.getObjectByName('chest')
    const wrist = actor.root.getObjectByName('wrist1')
    const palm = chest.worldToLocal(wrist.localToWorld(new Vector3(0, -0.286, 0.008)))
    assert.ok(palm.y > 0.11 && palm.z > 0.2)
  } finally {
    actor.dispose()
  }
})

test('leaving a roster gesture restores equipped field and encounter wrists', (t) => {
  t.mock.method(Math, 'random', () => 0.37)
  for (const { role, name } of pilots) {
    const preview = createActor(role, name), field = createActor(role, name)
    try {
      for (const battle of [false, true]) {
        preview.poseForRoster()
        preview.update(0, false, 0, battle)
        field.update(0, false, 0, battle)
        for (const side of [-1, 1]) {
          const wrist = 'wrist' + side
          assert.deepEqual(preview.root.getObjectByName(wrist).quaternion.toArray(),
            field.root.getObjectByName(wrist).quaternion.toArray(), name)
        }
      }
    } finally {
      preview.dispose()
      field.dispose()
    }
  }
})

test('outfit and party inspection contain the outer arms through breathing and turns', (t) => {
  t.mock.method(Math, 'random', () => 0)
  for (const [role, name, side, seat] of [['warden', 'Ironwright', -1, 1], ['seer', 'Runekeeper', 1, 3]]) {
    const actor = createActor(role, name)
    try {
      for (const s of [-1, 1]) actor.root.getObjectByName('grip' + s).visible = false
      for (const [detail, angle, width, height, count] of [
        ['outfit', 30 * side, 390, 844, 4],
        ['party', 0, 390, 844, 4],
        ['party', 30 * side, 390, 844, 4],
        ['party', 30 * side, 390, 844, 3],
        ['party', 30 * side, 1440, 900, 4],
      ]) {
        const lens = detail === 'outfit' ? portraitLens(detail, width, height) : partyPortrait(count, width, height, angle * Math.PI / 180)
        const offset = lens.offsets?.[Math.min(seat, count - 1)]
        actor.root.position.set(offset?.x ?? 0, 0.1, offset?.z ?? 0)
        actor.root.rotation.y = (offset?.yaw ?? 0) + angle * Math.PI / 180
        const camera = new PerspectiveCamera(fieldOfView, width / height, 0.08, 300)
        camera.position.set(0, lens.center, lens.distance)
        camera.zoom = lens.zoom
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        const matrix = new Matrix4(), point = new Vector3()
        let margin = Infinity
        for (let frame = 0; frame <= 90; frame++) {
          actor.update(frame ? 0.1 : 0)
          actor.poseForRoster(offset ? Math.min(seat, count - 1) : undefined, count)
          actor.root.updateMatrixWorld(true)
          actor.root.getObjectByName('arm' + side).traverseVisible(mesh => {
            if (!mesh.isMesh) return
            matrix.multiplyMatrices(projection, mesh.matrixWorld)
            for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
              mesh.getVertexPosition(i, point).applyMatrix4(matrix)
              margin = Math.min(margin, width * (1 - Math.abs(point.x)) / 2)
            }
          })
        }
        assert.ok(margin >= 5, name + ' ' + detail + ' at ' + angle + ' degrees, ' + width + 'px with ' + count + ' seats: ' + margin + 'px')
      }
    } finally {
      actor.dispose()
    }
  }
})

// Project both arms and the hair behind the head. On a turn the previously
// hidden cuff or a long strand can become the outer edge of the silhouette.
test('every pilot can take either outside place across the full party orbit', (t) => {
  t.mock.method(Math, 'random', () => 0)
  const clip = new Matrix4(), matrix = new Matrix4(), point = new Vector3()
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    try {
      const get = id => actor.root.getObjectByName(id)
      const parts = []
      for (const side of [-1, 1]) get('grip' + side).visible = false
      for (const id of ['arm-1', 'arm1', 'tresses']) {
        get(id).traverseVisible(mesh => {
          if (mesh.isMesh) parts.push(mesh)
        })
      }
      const trains = []
      get('mantle').traverseVisible(mesh => {
        if (mesh.isMesh) trains.push(mesh)
      })
      for (const [width, height] of [[320, 568], [850, 900]]) {
        const camera = new PerspectiveCamera(fieldOfView, width / height, 0.08, 300)
        for (const count of [2, 3, 4]) {
          const silhouette = count === 3 ? parts : parts.concat(trains)
          for (let degree = -180; degree < 180; degree += count === 3 ? 30 : 15) {
            const turn = degree * Math.PI / 180
            const lens = partyPortrait(count, width, height, turn)
            camera.position.set(0, lens.center, lens.distance)
            camera.zoom = lens.zoom
            camera.updateProjectionMatrix()
            camera.updateMatrixWorld()
            clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
            for (const seat of [count === 2 ? 0 : 1, count - 1]) {
              const { x, z, yaw } = lens.offsets[seat]
              actor.root.position.set(x, 0.1, z)
              actor.root.rotation.y = turn + yaw
              actor.update(0.17)
              actor.poseForRoster(seat, count)
              actor.root.updateMatrixWorld(true)
              let margin = Infinity
              for (const mesh of silhouette) {
                matrix.multiplyMatrices(clip, mesh.matrixWorld)
                for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
                  mesh.getVertexPosition(i, point).applyMatrix4(matrix)
                  margin = Math.min(margin, width * (1 - Math.abs(point.x)) / 2)
                }
              }
              assert.ok(Number.isFinite(margin) && margin > 5,
                [name, width, count, degree, seat, margin].join(' '))
            }
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('party poses vary the eye line, keep boots planted and yield to solo inspection', (t) => {
  t.mock.method(Math, 'random', () => 0)
  const lens = partyPortrait(4, 1280, 720)
  const camera = new PerspectiveCamera(fieldOfView, 1280 / 720, 0.08, 300)
  camera.position.set(0, lens.center, lens.distance)
  camera.zoom = lens.zoom
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  for (const party of [[0, 1, 2, 3], [2, 3, 4, 10]]) {
    const eyes = party.map((id, seat) => {
      const { role, name } = pilots[id]
      const { x, z, yaw } = lens.offsets[seat]
      const actor = createActor(role, name)
      try {
        actor.root.position.set(x, 0.1, z)
        actor.root.rotation.y = yaw
        const head = actor.root.getObjectByName('head')
        actor.update(0)
        actor.poseForRoster()
        const solo = head.quaternion.clone()
        actor.poseForRoster(seat, 4)
        assert.ok(solo.angleTo(head.quaternion) > 0.045)
        const eye = head.localToWorld(new Vector3(0, 0.055, 0.15)).project(camera)
        for (const s of [-1, 1]) {
          const ankle = actor.root.getObjectByName('ankle' + s)
          const foot = ankle.localToWorld(new Vector3(0, -0.115, 0))
          assert.ok(Math.abs(foot.y - 0.1) < 0.001, name + ' sole')
        }
        actor.update(0)
        actor.poseForRoster()
        assert.deepEqual(actor.root.scale.toArray(), [1, 1, 1])
        assert.ok(solo.angleTo(head.quaternion) < 1e-6)
        return 360 * (1 - eye.y)
      } finally {
        actor.dispose()
      }
    })
    const spread = Math.max(...eyes) - Math.min(...eyes)
    assert.ok(spread > 33 && spread < 90, 'eye lines ' + eyes)
  }
})
