import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { silkSweeps } from './silk-sweeps.mjs'

test('crown sections join around the whorl and narrow to individual points', () => {
  for (const alias of ['marshal', 'ironwright', 'pathfinder', 'runekeeper', 'glasswing', 'goldveil']) {
    const panels = []
    silkSweeps(
      {
        grid: (_head, _cols, _rows, point, _shade, _tint, id) => {
          if (id < 330) panels.push(point)
        },
      },
      null,
      alias,
    )
    assert.ok(panels.length >= 10)
    for (const [i, panel] of panels.entries()) {
      const next = panels[(i + 1) % panels.length]
      const gap = (a, b) => new Vector3(...a).distanceTo(new Vector3(...b))
      for (const t of [0, 0.13, 0.3, 0.45]) {
        assert.ok(gap(panel(1, t), next(0, t)) < 0.00001, alias + ' root seam ' + i)
      }
      assert.ok(gap(panel(0, 1), panel(1, 1)) < 0.00001, alias + ' blunt tip')
      assert.ok(gap(panel(0.5, 1), next(0.5, 1)) > 0.01, alias + ' coincident tips')
    }
  }
})
