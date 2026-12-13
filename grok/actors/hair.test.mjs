import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Raycaster, Vector3 } from 'three'
import { forge, joint } from './forge.mjs'
import { ornaments } from './hair-accents.mjs'
import { createActor } from '../actors.mjs'
import { pilots } from '../pilots.mjs'

// Probe the forehead and upper cranium above the open hairline. Offsetting
// a fitted dome toward its part used to expose skin on the opposite side.
test('each crown surrounds the head contour through a full turn', () => {
  const ray = new Raycaster()
  const rings = [
    // Height, minimum lateral and forward radii of the covered head.
    [0.251, 0.17, 0.142],
    [0.304, 0.13, 0.111],
    [0.329, 0.084, 0.078],
  ]
  for (const { role, name } of pilots) {
    const actor = createActor(role, name)
    try {
      // The isolated clone shares the field mesh in its authored coordinate frame.
      const crown = actor.root.getObjectByName('hairCrown').clone(false)
      for (const [height, width, depth] of rings) {
        for (let i = 0; i < 32; i++) {
          const a = ((i + 0.37) * Math.PI) / 16,
            x = Math.sin(a),
            z = Math.cos(a)
          ray.set(new Vector3(0.6 * x, height, 0.6 * z), new Vector3(-x, 0, -z))
          const hit = ray.intersectObject(crown, false)[0]
          const contour = 1 / Math.hypot(x / width, z / depth)
          assert.ok(hit && 0.6 - hit.distance > contour, `${name} at height ${height}, heading ${i}`)
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('the portrait fringe clears the irises and hair covers the center nape', () => {
  const ray = new Raycaster()
  for (const { name, role } of pilots) {
    const actor = createActor(role, name)
    try {
      const rigid = actor.root.getObjectByName('hairCrown').clone(false)
      const soft = actor.root.getObjectByName('looseHair')?.clone(false)
      if (soft) {
        soft.position.copy(actor.root.getObjectByName('tresses').position)
        soft.updateMatrixWorld()
      }
      const hair = soft ? [rigid, soft] : [rigid]
      for (const x of [-0.087, -0.066, 0.066, 0.087]) {
        ray.set(new Vector3(x, 0.064, 0.6), new Vector3(0, 0, -1))
        const faceDepth = 0.158
        assert.ok(
          ray.intersectObjects(hair, false).every((hit) => hit.point.z < faceDepth),
          name + ' eye',
        )
      }
      for (const x of [-0.045, 0, 0.045]) {
        ray.set(new Vector3(x, -0.064, -0.6), new Vector3(0, 0, 1))
        assert.ok(
          ray.intersectObjects(hair, false).some((hit) => hit.point.z < -0.059),
          name + ' nape',
        )
      }
    } finally {
      actor.dispose()
    }
  }
})

test('the sculpted fringes keep both irises visible from either three-quarter angle', () => {
  const ray = new Raycaster()
  const eye = new Vector3()
  const sight = new Vector3()
  for (const { name, role } of pilots.filter(({ name }) => ['Marshal', 'Ironwright', 'Pathfinder', 'Runekeeper', 'Glasswing', 'Goldveil', 'Watchtower', 'Aegis', 'Augur'].includes(name))) {
    const actor = createActor(role, name)
    try {
      const crown = actor.root.getObjectByName('hairCrown').clone(false)
      for (const x of [-0.087, -0.066, 0.066, 0.087]) {
        eye.set(x, 0.064, 0.158)
        for (const yaw of [-Math.PI / 6, Math.PI / 6]) {
          sight.set(Math.sin(yaw), 0, Math.cos(yaw))
          ray.set(eye, sight)
          assert.equal(ray.intersectObject(crown, false).length, 0, name + ' iris at ' + yaw)
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('the leads’ metal catches clear the iris sightlines through a half turn', () => {
  const ray = new Raycaster()
  const eye = new Vector3(), sight = new Vector3()
  for (const { name } of pilots.slice(0, 4)) {
    const head = new Group()
    head.name = 'head'
    const loose = joint(head, 'tresses', 0, 0, -0.005)
    const metal = forge({ illustrated: true })
    ornaments(metal, head, loose, name.toLowerCase())
    metal.finish()
    head.updateMatrixWorld(true)
    for (const x of [-0.087, -0.066, 0.066, 0.087]) {
      for (let angle = -90; angle <= 90; angle += 5) {
        const yaw = angle * Math.PI / 180
        ray.set(eye.set(x, 0.064, 0.158), sight.set(Math.sin(yaw), 0, Math.cos(yaw)))
        assert.equal(ray.intersectObject(head, true).length, 0, name + ' at ' + angle)
      }
    }
    head.traverse(mesh => {
      if (mesh.isMesh) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    })
  }
})

test('Pathfinder’s ponytail bends above the ear and carries the ends past the tie', () => {
  const actor = createActor('ranger', 'Pathfinder')
  try {
    const mesh = actor.root.getObjectByName('looseHair')
    const p = mesh.geometry.getAttribute('position')
    const [side, trail] = mesh.geometry.morphAttributes.position
    let upperBend = false,
      tipFollow = false
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) < -0.27 && p.getY(i) > 0.13 && side.getX(i) > 0.026) upperBend = true
      if (p.getX(i) < -0.40 && p.getY(i) < -0.50 && trail.getZ(i) < -0.24) tipFollow = true
    }
    assert.ok(upperBend, 'the bend starts along the arc above the ear')
    assert.ok(tipFollow, 'the tail tip follows through in the travel direction')
  } finally {
    actor.dispose()
  }
})

test('Runekeeper’s rear locks remain visible over the docked train', () => {
  const actor = createActor('seer', 'Runekeeper')
  try {
    actor.poseForRoster()
    actor.root.updateMatrixWorld(true)
    const chest = actor.root.getObjectByName('chest')
    const hair = actor.root.getObjectByName('looseHair')
    const train = actor.root.getObjectByName('train')
    for (const y of [0.27, 0.32, 0.38, 0.44]) {
      const at = chest.localToWorld(new Vector3(0, y, 0))
      const ray = new Raycaster(new Vector3(at.x, at.y, -3), new Vector3(0, 0, 1))
      const lock = ray.intersectObject(hair)[0]
      const cloth = ray.intersectObject(train)[0]
      assert.ok(lock && cloth && lock.distance < cloth.distance, 'rear silhouette at ' + y)
    }
  } finally {
    actor.dispose()
  }
})

test('Runekeeper’s front locks and split ends clear the jacket in motion', (t) => {
  t.mock.method(Math, 'random', () => 0.75)
  for (const [motion, speed, frames] of [['walk', 3, 120], ['sprint', 12, 120], ['strike', 0, 40]]) {
    const actor = createActor('seer', 'Runekeeper')
    try {
      const hair = actor.root.getObjectByName('looseHair')
      const jacket = actor.root.getObjectByName('jacket')
      const position = hair.geometry.attributes.position
      // Locate the authored endpoints independently of ribbon batching.
      const probes = []
      for (const side of [-1, 1]) {
        for (const [x, y] of [[0.268, -1.19], [0.307, -0.89], side < 0 ? [0.267, -0.66] : [0.304, -0.805]]) {
          let tip = -1
          for (let i = 0; i < position.count; i++) {
            if (Math.abs(position.getX(i) - side * x) < 0.001 && Math.abs(position.getY(i) - y) < 0.001) tip = i
          }
          assert.ok(tip >= 0)
          // Each row spans three vertices. Sample the free tip and three
          // points up the taper where its outer edge crosses the chest.
          probes.push(tip, tip - 6, tip - 12, tip - 18)
        }
      }
      if (motion === 'strike') actor.play('strike')
      const ray = new Raycaster()
      const point = new Vector3()
      let jacketHits = 0
      for (let frame = 0; frame < frames; frame++) {
        actor.update(1 / 60, speed > 0, speed / 60)
        actor.root.updateMatrixWorld(true)
        for (const vertex of probes) {
          hair.localToWorld(hair.getVertexPosition(vertex, point))
          ray.ray.origin.set(point.x, point.y, 3)
          ray.ray.direction.set(0, 0, -1)
          const cloth = ray.intersectObject(jacket, false)[0]
          if (cloth) {
            jacketHits++
            assert.ok(point.z >= cloth.point.z, motion + ' frame ' + frame)
          }
        }
      }
      assert.ok(jacketHits >= frames, motion + ' sampled the jacket')
    } finally {
      actor.dispose()
    }
  }
})

test('Pathfinder’s loose ends clear the moving sleeve and storm flap', (t) => {
  t.mock.method(Math, 'random', () => 0.37)
  const turns = ['strike', 'mark', 'guard', 'rest']
  for (const [pose, speed] of [
    ['roster', 0], ['walk', 3], ['sprint', 12],
    ...turns.map((move) => [move, 0]),
  ]) {
    const actor = createActor('ranger', 'Pathfinder')
    try {
      const hair = actor.root.getObjectByName('looseHair')
      const shoulder = ['sleeve', 'stormFlap'].map(name => actor.root.getObjectByName(name))
      const probes = []
      const positions = hair.geometry.attributes.position
      for (let i = 0; i < positions.count; i++) {
        if (positions.getY(i) < 0) probes.push(i)
      }
      assert.ok(probes.length > 0)
      for (const mesh of shoulder) mesh.geometry.computeBoundingBox()
      if (pose === 'roster') actor.poseForRoster()
      const battle = turns.includes(pose)
      if (battle) actor.play(pose)

      // Test morphed vertices in each garment's own space so turning the arm
      // doesn't inflate its bounds. A margin also catches near-tangent tips.
      const point = new Vector3()
      for (let frame = 0; frame < (pose === 'roster' ? 1 : 120); frame++) {
        if (pose !== 'roster') actor.update(1 / 60, speed > 0, speed / 60, battle)
        actor.root.updateMatrixWorld(true)
        for (const mesh of shoulder) {
          const toGarment = mesh.matrixWorld.clone().invert().multiply(hair.matrixWorld)
          for (const i of probes) {
            hair.getVertexPosition(i, point).applyMatrix4(toGarment)
            assert.ok(mesh.geometry.boundingBox.distanceToPoint(point) > 0.002,
              `${pose}, frame ${frame}, vertex ${i} at ${mesh.name}`)
          }
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('front and three-quarter views leave the painted cheeks, nose and mouth clear', () => {
  const ray = new Raycaster()
  const forward = new Vector3(0, 0, -1)
  for (const { name, role } of pilots.filter(({ name }) => ['Marshal', 'Ironwright', 'Pathfinder', 'Runekeeper', 'Glasswing', 'Goldveil', 'Watchtower', 'Aegis', 'Augur'].includes(name))) {
    const actor = createActor(role, name)
    try {
      const head = actor.root.getObjectByName('head')
      head.updateWorldMatrix(true, true)
      const face = head.getObjectByName('facePaint')
      const hair = [head.getObjectByName('hairCrown'), head.getObjectByName('looseHair')].filter(Boolean)
      for (const [x, y] of [[-.08, .012], [.08, .012], [0, 0], [-.022, -.055], [.022, -.055]]) {
        const origin = head.localToWorld(new Vector3(x, y, 1))
        ray.set(origin, forward.clone().transformDirection(head.matrixWorld))
        const skin = ray.intersectObject(face, false)[0]
        assert.ok(skin, name + ' painted face landmark')
        for (const yaw of [-Math.PI / 6, 0, Math.PI / 6]) {
          const sight = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(head.matrixWorld)
          ray.set(skin.point, sight)
          assert.equal(ray.intersectObjects(hair, false).length, 0, name + ' at ' + yaw)
        }
      }
    } finally {
      actor.dispose()
    }
  }
})

test('Watchtower’s short side locks leave the lower jaw clear in profile', () => {
  const actor = createActor('warden', 'Watchtower')
  try {
    actor.poseForRoster(0, 4)
    const head = actor.root.getObjectByName('head')
    head.updateWorldMatrix(true, true)
    const hair = ['hairCrown', 'looseHair'].map(n => head.getObjectByName(n))
    const ray = new Raycaster()
    const direction = new Vector3(1, 0, 0).transformDirection(head.matrixWorld)
    // Sample from the outer profile up to the cheek, including the narrow
    // strip where an edge-on ribbon used to hang below the main side lock.
    for (let j = 0; j < 14; j++) {
      for (let k = 0; k < 17; k++) {
        const origin = head.localToWorld(new Vector3(-0.4, -0.13 + 0.002*j, 0.116 + 0.002*k))
        ray.set(origin, direction)
        for (const hit of ray.intersectObjects(hair, false)) {
          assert.ok(head.worldToLocal(hit.point).x > -0.17, 'loose strand across the jaw')
        }
      }
    }
  } finally {
    actor.dispose()
  }
})

test('Runekeeper’s chest locks stay in front of the jacket through the Rest bow and recovery', (t) => {
  t.mock.method(Math, 'random', () => 0.47)
  const actor = createActor('seer', 'Runekeeper')
  try {
    const hair = actor.root.getObjectByName('looseHair')
    const chest = actor.root.getObjectByName('chest')
    const jacket = actor.root.getObjectByName('jacket')
    const positions = hair.geometry.attributes.position
    const probes = []
    for (let i = 0; i < positions.count; i++) {
      if (positions.getY(i) < -0.18 && positions.getZ(i) > 0.14) probes.push(i)
    }
    const ray = new Raycaster(), point = new Vector3(), normal = new Vector3()
    for (let i = 0; i < 60; i++) actor.update(1 / 60, true, 16 / 60)
    actor.play('guard')
    for (let i = 0; i < 40; i++) actor.update(1 / 60, false, 0, true)
    actor.play('rest')
    for (let frame = 0; frame < 68; frame++) {
      actor.update(1 / 60, false, 0, true)
      actor.root.updateMatrixWorld(true)
      normal.set(0, 0, -1).transformDirection(chest.matrixWorld)
      let hits = 0
      for (const i of probes) {
        hair.localToWorld(hair.getVertexPosition(i, point))
        ray.set(point.addScaledVector(normal, -1), normal)
        const hit = ray.intersectObject(jacket, false)[0]
        if (!hit) continue
        hits++
        assert.ok(hit.distance > 1, 'front lock inside jacket on Rest frame ' + frame)
      }
      assert.ok(hits > 0, 'sampled the jacket on Rest frame ' + frame)
    }
  } finally {
    actor.dispose()
  }
})

test('Glasswing’s flowers and Goldveil’s clip remain seated and legible across a turn', () => {
  const ray = new Raycaster()
  const direction = new Vector3(), origin = new Vector3()
  for (const { name, role } of pilots.filter(p => ['Glasswing', 'Goldveil'].includes(p.name))) {
    const actor = createActor(role, name)
    try {
      const crown = actor.root.getObjectByName('hairCrown').clone(false)
      const head = new Group()
      head.name = 'head'
      const pins = forge({ illustrated: true })
      ornaments(pins, head, joint(head, 'tresses', 0, 0, -0.005), name.toLowerCase())
      pins.finish()
      head.updateMatrixWorld(true)
      const metal = head.children.filter(child => child.isMesh)
      for (const degrees of [-30, 0, 30, 60]) {
        const yaw = degrees * Math.PI / 180
        direction.set(-Math.sin(yaw), 0, -Math.cos(yaw))
        let area = 0, visible = 0
        for (let x = -40; x <= 158; x += 2) {
          for (let y = 65; y <= 172; y += 2) {
            origin.set(x * .002 * Math.cos(yaw), y * .002, -x * .002 * Math.sin(yaw))
            ray.set(origin.addScaledVector(direction, -.6), direction)
            const pin = ray.intersectObjects(metal, false)[0]
            if (!pin || pin.point.z < 0) continue
            area++
            const hair = ray.intersectObject(crown, false)[0]
            if (!hair || hair.distance > pin.distance) visible++
          }
        }
        assert.ok(area >= 100 && visible / area > (degrees === -30 ? .67 : .75),
          name + ' visible ornament samples at ' + degrees + ' degrees: ' + visible + '/' + area)
      }
      for (const mesh of metal) mesh.geometry.dispose()
    } finally {
      actor.dispose()
    }
  }
})

test('Astrolabe’s cheek curls and temple tuft descend into tapered tips', () => {
  const actor = createActor('seer', 'Astrolabe')
  try {
    // Each ribbon has a UV lane. Sample its center through the last quarter,
    // where the old cheek lock turned into a horizontal shelf.
    for (const [mesh, lanes] of [['looseHair', [31, 32, 33, 34]], ['hairCrown', [36]]]) {
      const { position, uv } = actor.root.getObjectByName(mesh).geometry.attributes
      for (const lane of lanes) {
        const points = []
        for (let i = 0; i < position.count; i++) {
          if (uv.getX(i) === lane + 0.5 && uv.getY(i) >= 0.75)
            points.push(new Vector3().fromBufferAttribute(position, i))
        }
        assert.ok(points.length >= 4)
        const tangents = points.slice(1).map((p, i) => p.clone().sub(points[i]).normalize())
        for (const [i, tangent] of tangents.entries()) {
          assert.ok(tangent.y < -0.35, 'level tip on lock ' + lane)
          if (i) assert.ok(tangent.dot(tangents[i - 1]) > 0.75, 'abrupt turn on lock ' + lane)
        }
      }
    }
  } finally {
    actor.dispose()
  }
})
