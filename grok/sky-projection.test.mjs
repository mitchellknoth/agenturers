import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix3, PerspectiveCamera, Vector3 } from 'three'
import { vistaProjection } from './sky-projection.mjs'

test('the distant observatory covers the establishing shot across orientations and turns', () => {
  for (const aspect of [320 / 844, 390 / 844, 1, 16 / 9, 2.5, 3.2])
    for (const axis of [0, -1.5, 2.5, 5.2])
      for (const pitch of [0.028, 0.109, 0.39]) {
        const projection = vistaProjection(new Matrix3(), axis, pitch, 45, aspect, 1672 / 941)
        const camera = new PerspectiveCamera(45, aspect, 0.08, 300)
        const forward = new Vector3(
          -Math.sin(axis) * Math.cos(pitch),
          -Math.sin(pitch),
          -Math.cos(axis) * Math.cos(pitch),
        )
        camera.position.set(-20, 3, 44)
        camera.lookAt(camera.position.clone().add(forward))
        camera.updateMatrixWorld()
        function uv(x, y) {
          const r = new Vector3(x, y, 0.5)
            .unproject(camera)
            .sub(camera.position)
            .normalize()
            .applyMatrix3(projection)
          return [r.x / r.z + 0.5, r.y / r.z + 0.5]
        }
        for (const u of [...uv(-1, -1), ...uv(1, 1)]) assert.ok(u >= 0 && u <= 1)
        assert.ok(uv(-1, 0)[0] < uv(1, 0)[0] && uv(0, -1)[1] < uv(0, 1)[1])
        assert.ok(uv(-1, 0)[0] < 0.23, 'the arch survives the portrait crop')
        const center = uv(0, 0)
        camera.position.add(new Vector3(8, -2, 5))
        camera.updateMatrixWorld()
        center.forEach((value, i) => assert.ok(Math.abs(value - uv(0, 0)[i]) < 1e-9))
      }
})
