import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { partedCrown } from './parted-crown.mjs'

test('crown sections join around the whorl and narrow to individual points', () => {
  for (const [alias, count] of [['marshal', 14], ['ironwright', 13], ['pathfinder', 14], ['runekeeper', 16]]) {
    const panels = []
    partedCrown({ grid: (_head, _cols, _rows, point) => panels.push(point) }, null, alias, count)
    for (const [i, panel] of panels.entries()) {
      const next = panels[(i + 1) % panels.length]
      const gap = (a, b) => new Vector3(...a).distanceTo(new Vector3(...b))
      for (const t of [0, 0.13, 0.30, 0.45]) {
        assert.ok(gap(panel(1, t), next(0, t)) < 0.00001, alias + ' root seam ' + i)
      }
      assert.ok(gap(panel(0, 1), panel(1, 1)) < 0.00001, alias + ' blunt tip')
      assert.ok(gap(panel(0.5, 1), next(0.5, 1)) > 0.01, alias + ' coincident tips')
    }
  }
})
