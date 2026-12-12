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
