import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Color, Raycaster, Vector3 } from 'three'
import { createActor } from '../actors.mjs'

test('the seers’ brooch settings seat against the outer garment and the ivory stole meets the wrap', () => {
  const origin = new Vector3(), down = new Vector3(0, 0, -1), ray = new Raycaster()
  for (const [name, x, y, rx, ry, sides] of [
    ['Runekeeper', 0.054, 0.481, 0.021, 0.029, 6],
    ['Glasswing', 0.026, 0.45, 0.022, 0.03, 5],
  ]) {
    const actor = createActor('seer', name)
    try {
      const chest = actor.root.getObjectByName('chest')
      const jacket = chest.getObjectByName('jacket')
      const metal = chest.children.find(m => m.isMesh && m.material.metalness > 0)
      const cloth = chest.children.find(m => m.isMesh && m.material.roughness === 0.94)
      const positions = metal.geometry.attributes.position
      for (let k = 0; k < sides; k++) {
        const angle = k * Math.PI * 2 / sides
        const px = x + rx * Math.sin(angle), py = y + ry * Math.cos(angle)
        ray.set(origin.set(px, py, 1), down)
        const garment = ray.intersectObjects([jacket, cloth], false)[0].point.z
        const depths = []
        for (let i = 0; i < positions.count; i++) {
          if (Math.abs(positions.getX(i) - px) < 1e-6 && Math.abs(positions.getY(i) - py) < 1e-6)
            depths.push(positions.getZ(i))
        }
        assert.ok(depths.length, name + ' missing rim vertex')
        const clearance = Math.min(...depths) - garment
        assert.ok(clearance >= 0 && clearance < 0.002, name + ' rim gap ' + clearance)
      }
      if (name === 'Runekeeper') {
        const tip = new Vector3(0, Infinity, 0), color = new Color()
        for (let i = 0; i < positions.count; i++) {
          if (positions.getZ(i) > 0.05 && positions.getY(i) < tip.y &&
              color.fromBufferAttribute(metal.geometry.attributes.color, i).getHex() === 0xc8b4c9)
            tip.fromBufferAttribute(positions, i)
        }
        assert.ok(Number.isFinite(tip.y))
        ray.set(origin.copy(tip).setZ(1), down)
        const gap = tip.z - ray.intersectObject(jacket, false)[0].point.z
        assert.ok(Math.abs(gap) < 0.002, 'unseated stole tip ' + gap)
      }
    } finally {
      actor.dispose()
    }
  }
})

test('Runekeeper’s violet and ivory shoulder facings cover the armholes in profile', () => {
  const actor = createActor('seer', 'Runekeeper')
  try {
    const chest = actor.root.getObjectByName('chest')
    const jacket = chest.getObjectByName('jacket')
    const cloth = chest.children.find(m => m.isMesh && m.material.roughness === 0.94)
    // Probe the crown between the arm and collar in local chest space. The
    // gaps appear inside the triangles, even when every corner is outside.
    const ray = new Raycaster()
    for (const side of [-1, 1]) {
      ray.ray.direction.set(-side, 0, 0)
      for (let y = 510; y <= 538; y += 2) {
        for (let z = -28; z <= 36; z += 2) {
          ray.ray.origin.set(side, y / 1000, z / 1000)
          const skin = ray.intersectObject(jacket, false)[0]
          const facing = ray.intersectObject(cloth, false)[0]
          assert.ok(facing?.distance < skin.distance, 'exposed shoulder at ' + [side, y, z])
        }
      }
    }
  } finally {
    actor.dispose()
  }
})

// The binding follows a sampled fold. A seam that clears its control points
// can still be buried halfway across one of the rendered triangles.
test('the four folded collars keep their metal edges outside the fabric', () => {
  const ray = new Raycaster(),
    dye = new Color(),
    center = new Vector3(),
    v = new Vector3()
  for (const [role, name, color, low, high] of [
    ['ranger', 'Goldveil', 0xe3bb6a, 0.5, 0.544],
    ['seer', 'Runekeeper', 0xded1f5, 0.488, 0.553],
    ['seer', 'Glasswing', 0xf5effa, 0.5, 0.55],
    ['ranger', 'Pathfinder', 0xe3bb6a, 0.47, 0.572],
  ]) {
    const hero = createActor(role, name)
    try {
      const chest = hero.root.getObjectByName('chest')
      const cloth = chest.children.find((m) => m.isMesh && m.material.roughness === 0.94)
      const rim = chest.children.find((m) => m.isMesh && m.material.metalness > 0)
      const { position, color: pigment } = rim.geometry.attributes
      assert.equal(rim.geometry.index, null)
      let samples = 0
      for (let i = 0; i < position.count; i += 3) {
        if (dye.fromBufferAttribute(pigment, i).getHex() !== color) continue
        center.set(0, 0, 0)
        for (let j = 0; j < 3; j++) center.add(v.fromBufferAttribute(position, i + j))
        center.multiplyScalar(1 / 3)
        if (center.y < low || center.y > high) continue
        ray.ray.direction.set(-center.x, 0, -center.z).normalize()
        ray.ray.origin.copy(center).addScaledVector(ray.ray.direction, -0.5)
        const [surface] = ray.intersectObject(cloth, false)
        const gap = surface?.distance - 0.5
        assert.ok(gap > 0 && gap < 0.005, name + ' trim at ' + center.toArray() + ' gap ' + gap)
        samples++
      }
      assert.ok(samples >= 40, name + ' binding disappeared')
    } finally {
      hero.dispose()
    }
  }
})

test('front-facing shoulder fabric covers the lining across the tight bend', () => {
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
  for (const [role, name, left, right, low, high] of [
    ['seer', 'Runekeeper', 78, 108, 523, 531],
    ['ranger', 'Goldveil', -100, -66, 514, 526],
  ]) {
    const hero = createActor(role, name)
    try {
      const chest = hero.root.getObjectByName('chest')
      const jacket = chest.getObjectByName('jacket')
      const cloth = chest.children.find((m) => m.isMesh && m.material.roughness === 0.94)
      for (let x = left; x <= right; x += 2)
        for (let y = low; y <= high; y++) {
          ray.ray.origin.set(x / 1000, y / 1000, 1)
          const [hit] = ray.intersectObjects([cloth, jacket], false)
          assert.ok(hit?.object === cloth, name + ' lining visible at ' + [x, y])
        }
    } finally {
      hero.dispose()
    }
  }
})

test('the print stays out of Glasswing’s wing opening and Pathfinder’s bow shoulder', () => {
  for (const [role, name] of [
    ['seer', 'Glasswing'],
    ['ranger', 'Pathfinder'],
  ]) {
    const hero = createActor(role, name)
    try {
      const jacket = hero.root.getObjectByName('jacket')
      const { position, opening } = jacket.geometry.attributes
      let samples = 0
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i)
        const inside =
          name === 'Glasswing'
            ? z > 0 && y > 0.487 && y < 0.508 && Math.abs(x) < 0.084
            : x > 0.083 && z < -0.01 && y > 0.48 && y < 0.521
        if (!inside) continue
        assert.ok(opening.getX(i) > 0.69, name + ' printed cloth at ' + [x, y, z])
        samples++
      }
      assert.ok(samples >= 10, name + ' opening disappeared')
    } finally {
      hero.dispose()
    }
  }
})
