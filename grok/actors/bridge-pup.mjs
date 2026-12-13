import * as T from 'three'
import { forge, joint } from './forge.mjs'

const { smoothstep } = T.MathUtils
const honey = 0xcb6c39, toast = 0x8f4129, sable = 0x512634
const milk = 0xffefd4, oat = 0xf8cd94, ink = 0x291c2b, rose = 0xf17179

// A single stage companion for the discovery in Under the Bridge.
// Local dimensions are millimetres. Forward is +Z as on the pilot rigs.
function model(scene) {
  const root = joint(scene, 'bridgePup')
  root.scale.setScalar(0.001)
  const body = joint(root, 'pupBody'), head = joint(root, 'pupHead')
  const eyes = joint(head, 'pupEyes')
  const tongue = joint(head, 'pupTongue', 0, -36, 110)
  const bell = joint(body, 'collarBell', 0, -93, 75)
  const w = forge({ illustrated: true, metalness: 0, roughness: 0.85 })
  const paws = joint(root, 'pupPaws')
  const ears = []
  function oval(bone, color, center, axes, rotation, smooth = 12, glow = false) {
    w.add(bone, new T.SphereGeometry(1, smooth, Math.max(6, smooth / 2)), color,
      center, axes, rotation, glow)
  }
  function tuft(bone, color, points, width, depth) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    w.shell(bone, color, 8, 8, (u, v) => {
      const p = curve.getPoint(v), theta = 2 * Math.PI * u
      const s = Math.sin(Math.PI * v) ** 0.62 * (1.45 - v)
      return [p.x + width * s * Math.cos(theta), p.y, p.z + depth * s * Math.sin(theta)]
    })
  }

  // The paws come up behind the handrail, then fold over its inner lip.
  const timber = joint(root, 'bridgeRail', 0, 1359, 636)
  const block = (c, x, y, z, a, b, d, tilt) =>
    w.add(timber, new T.BoxGeometry(1, 1, 1), c, [x, y, z], [a, b, d], tilt)
  // Planks, weathered grain, and two brass straps keep the support legible
  // through the lower edge of the vignette, especially on a phone.
  block(0x49333a, 0, -420, -13, 3150, 810, 62)
  for (let i = -5; i <= 5; i++) {
    const x = 139 * i
    block(i % 2 ? 0x6c4e49 : 0x805749, x, -379, 21, 133, 620, 23)
    block(0x996b51, x - 60, -368, 33, 5, 620, 3)
    w.gem(timber, 0xa28368, [x - 49, -123, 34], [6, 6, 4])
    w.gem(timber, 0xa28368, [x + 49, -123, 34], [6, 6, 4])
  }
  block(0x533b40, 0, -59, 0, 3100, 82, 92)
  block(0x9f6948, 0, -32, 0, 3100, 53, 100)
  block(0xbf895b, 0, -7, 0, 3100, 13, 98)
  block(0xe4b378, 0, -7, 50, 3100, 2, 3)
  block(0xbf804e, 0, -58, 51, 3100, 3, 4)
  block(0x865948, 0, -91, 49, 3100, 11, 9)
  for (let i = 0; i < 32; i++) {
    const x = Math.sin(i * 121) * 590, y = -13 - (i * 23) % 38
    w.shell(timber, i % 3 ? 0x805042 : 0xc58c62, 8, 1, (u, v) =>
      [x + (u - 0.5) * (55 + i * 4), y + 3 * Math.sin(u * 5 + i) + 2.9 * v * Math.sin(u * Math.PI), 50.3])
  }
  for (const x of [-359, 359]) {
    block(0x49505a, x, -50, 0, 54, 107, 110)
    for (const d of [-1, 1]) {
      block(0xb89068, x + 22 * d, -50, 0, 5, 111, 113)
      w.gem(timber, 0xe1af72, [x, -47 + d * 35, 56], [6, 6, 5])
    }
    block(0xd09450, x, -46, 55, 24, 24, 7, [0, 0, 0.785])
    block(0x744634, x, -46, 60, 15, 15, 4, [0, 0, 0.785])
    w.gem(timber, 0xe6ab5a, [x, -46, 63], [6, 6, 5])
  }

  oval(body, honey, [0, -211, -16], [91, 158, 95], [-0.2, 0, 0], 20)
  oval(body, milk, [0, -178, 26], [76, 122, 72], null, 18)
  oval(body, milk, [0, -94, 0], [89, 57, 79], null, 20)
  // The red collar is the clue in the second line. The bell hangs free.
  w.rod(body, 0xa22735, [0, -113, 0], [0, -84, 0], 89, 86, false, 32)
  for (const y of [-110, -86]) w.ring(body, 0xf2875c, [0, y, 0], 88, 1.8, [Math.PI / 2, 0, 0])
  w.ring(bell, 0xf2be61, [0, -19, 14], 8, 2.7)
  oval(bell, 0xf3ac38, [0, -39, 15], [18, 18, 18])
  w.ring(bell, 0xffcd61, [0, -41, 15], 17.6, 1.9, [Math.PI / 2, 0, 0])
  oval(bell, sable, [0, -48, 30], [3.7, 4.8, 1.6])
  oval(bell, 0xfff3bb, [-7, -31, 29], [4, 3, 2], null, 8, true)

  // The forehead narrows towards a blaze between the eyes.
  oval(head, honey, [0, 0, 0], [103, 95, 91], null, 36)
  w.shell(head, milk, 8, 16, (u, v) => {
    const y = 90 - v * 123
    const x = (2 * u - 1) * (6 + 10 * (1 - v) + 42 * v ** 5)
    return [x, y, 92 * Math.sqrt(1 - (y / 95) ** 2 - (x / 103) ** 2)]
  })
  oval(head, milk, [0, -40, 28], [104, 53, 64], null, 24)
  oval(head, ink, [0, -42, 100], [34, 24, 28], null, 16)
  oval(head, milk, [0, -55, 91], [32, 19, 37])
  oval(tongue, rose, [0, -4, 33], [16, 7, 36], [-0.17, 0, 0], 20)
  oval(tongue, 0xffb3a9, [0, 0, 59], [13, 6, 12])
  oval(head, milk, [0, -12, 98], [45, 29, 43], null, 20)
  oval(head, ink, [0, -3, 137], [23, 15, 14], [-0.21, 0, 0], 20)
  oval(head, 0x947080, [-5, 6, 145], [9, 3, 3])

  for (const s of [-1, 1]) {
    // Forepaws with a split cream stocking.
    oval(paws, honey, [s * 62, 48, -103], [32, 33, 97], [0.33, 0, 0], 16)
    oval(paws, milk, [s * 65, 33, -40], [31, 32, 56], [0.29, 0, 0], 16)
    oval(paws, milk, [s * 64, 23, 7], [34, 23, 42], [0.17, 0, 0], 16)
    for (const n of [-1, 0, 1])
      oval(paws, milk, [s * (64 + n * 18), 16, 32 - Math.abs(n) * 4], [15, 16, 19])
    tuft(body, milk, [[s * 72, -108, 22], [s * 82, -126, 34], [s * 109, -142, 58]], 17, 22)
    oval(head, milk, [s * 19, -26, 110], [29, 21, 28], null, 18)
    for (const [x, y] of [[35, -25], [29, -30], [34, -33]])
      oval(head, 0xb76c51, [s * x, y, 134 - 0.5 * (x - 28)], [1.7, 1.7, 1.7], null, 8)
    // Tufts follow the cheek rather than a flat silhouette.
    tuft(head, oat, [[s * 79, 19, 6], [s * 93, -9, 13], [s * 126, -22, 18]], 17, 30)
    tuft(head, milk, [[s * 78, -6, 9], [s * 94, -35, 25], [s * 120, -49, 14]], 16, 31)
    tuft(head, milk, [[s * 77, -33, 5], [s * 88, -55, 16], [s * 107, -76, 7]], 14, 28)
    oval(head, oat, [s * 50, 36, 69], [16, 6, 8], [0, s * 0.45, -s * 0.23])
    const rot = [0, s * 0.55, 0]
    oval(eyes, sable, [s * 55, 6, 75], [21, 25, 12], rot, 20)
    oval(eyes, ink, [s * 55, 6, 78], [18, 23, 12], rot, 20)
    oval(eyes, 0xbc6634, [s * 59, -4, 84], [14, 11, 5], rot)
    oval(eyes, ink, [s * 59, 9, 86], [13, 17, 6], rot)
    oval(eyes, 0xffffff, [s * 54, 16, 91], [5.9, 6.2, 4], rot, 12, true)
    oval(eyes, 0xffe1a0, [s * 69, -3, 84], [2.9, 2.8, 2.8], rot, 8, true)
    const ear = joint(head, 'pupEar' + s, s * 68, 57, -16)
    ears.push(ear)
    // A dark curled tip and velvet lining on the nearer fold.
    oval(ear, toast, [s * 33, -20, -5], [40, 70, 21], [0.32, s * 0.19, s * 0.47], 20)
    oval(ear, sable, [s * 44, -39, 3], [37, 60, 22], [0.24, s * 0.37, s * 0.31], 20)
    oval(ear, 0x703737, [s * 38, -36, 9], [33, 57, 20], [0.24, s * 0.34, s * 0.36], 20)
    tuft(ear, toast, [[s * 15, 28, 14],[s * 37, 1, 27],[s * 57, -39, 23]], 18, 10)
  }
  tuft(head, honey, [[-36, 82, 0],[0, 94, 0],[45, 110, 0]], 22, 17)
  w.finish()

  return { root, body, head, eyes, tongue, paws, ears, bell, timber }
}

export function bridgePup(scene) {
  const { root, body, head, eyes, tongue, paws, ears, bell, timber } = model(scene)
  const jaw = new T.Vector3(), tip = new T.Vector3()
  // Solve the two contacts in model space. The bottom of the pads
  // rests on the top of the rail independently of the body's pitch.
  const bounds = (group) => {
    const { geometry } = group.children[0]
    geometry.computeBoundingBox()
    return geometry.boundingBox
  }
  const standing = 1584
  const drop = standing + bounds(paws).min.y - timber.position.y
  const tongueLength = bounds(tongue).max.z
  const extension = 1.87
  return {
    root,
    pose(face, { side, touch, time, x }) {
      root.visible = true
      face.updateWorldMatrix(true, false)
      face.getVertexPosition(face.geometry.userData.chin, jaw).applyMatrix4(face.matrixWorld)
      const d = time - touch
      const up = smoothstep(time, 0.04, 0.85)
      const land = smoothstep(time, 0.55, 0.91)
      const leap = smoothstep(d, -0.43, -0.05) * (1 - smoothstep(d, 0.018, 0.44))
      const turn = smoothstep(d, 0.21, 1.04)
      const lick = smoothstep(d, -0.12, -0.01) * (1 - smoothstep(d, 0.01, 0.13))
      const settle = Math.sin(d * 15) * Math.exp(-Math.abs(d) * 4)
      const lift = standing - 525 * (1 - up) + 44 * Math.sin(Math.PI * up)
      const tilt = -0.28 - 0.225 * leap + 0.12 * turn
      tongue.scale.z = T.MathUtils.lerp(0.31, extension, lick)
      eyes.scale.y = 1 - 0.92 * leap
      head.rotation.set(tilt, -side * (1.27 + 1.23 * leap - 0.89 * turn),
        side * (0.15 * Math.sin(time * 3) + 0.15 * turn), 'YXZ')
      // Lead with the muzzle and extend only at the last instant. The
      // full reach meets the *deformed* jaw, even on the shortest pilot.
      tip.copy(tongue.position)
      tip.z += tongueLength * extension
      tip.applyQuaternion(head.quaternion)
      const reach = smoothstep(d, -0.55, -0.17) * (1 - smoothstep(d, 0.16, 0.63))
      head.position.set(x * 1000, lift + settle * 21 + 3 * Math.sin(time * 5), 410 + 18 * land)
        .lerp(jaw.multiplyScalar(1000).sub(tip), leap)
      body.rotation.y = -side * (0.23 + 0.17 * leap)
      body.rotation.x = -0.38 * leap
      body.position.set(x * 1000, lift + 24 * reach, 427)
        .lerp(head.position, leap * 0.71)
      const over = Math.sin(Math.PI * land)
      paws.position.set(x * 1000, lift - drop + 93 * over, timber.position.z - 139 + 134 * land)
      for (const [i, ear] of ears.entries()) {
        const direction = i ? 1 : -1
        const flop = direction === side ? -0.14 : 0.61
        ear.rotation.z = direction * (0.27 * Math.sin(time * 5 + i) + flop * leap + 0.41 * settle)
      }
      bell.rotation.z = side * (0.29 * Math.sin(time * 7) + 0.62 * settle)
    },
  }
}
