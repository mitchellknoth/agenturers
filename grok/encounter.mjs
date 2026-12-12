import * as T from 'three'

export function company(s) {
  return [
    s.self,
    ...(s.party ?? []).slice(1, 4).map((member, i) => ({
      ...member,
      id: `companion/${s.self.id}/${i + 1}/${member.role}/${member.name}`,
      hp: s.self.hp,
      level: s.self.level,
      partySlot: i + 1,
    })),
  ]
}

// Events retain the leader's public ID. Work backwards from the reported
// next slot so several accepted strikes in one poll keep their individual rigs.
export function turnSlots(events, hero, target, size, reported, previous = 0) {
  // A batched watch poll may contain an earlier road rest or another encounter.
  const boundary = events.findLastIndex(
    (e) => e.actor === hero && ['engage', 'move', 'flee', 'party'].includes(e.action),
  )
  const turns = events
    .slice(boundary + 1)
    .filter(
      (e) =>
        e.actor === hero &&
        ((e.target === target && ['strike', 'mark'].includes(e.action)) ||
          (e.target === hero && ['guard', 'rest'].includes(e.action))),
    )
  if (reported && turns.length > reported.turn - 1)
    turns.splice(0, turns.length - (reported.turn - 1))
  let slot = reported ? T.MathUtils.euclideanModulo(reported.slot - turns.length, size) : previous
  const result = new Map()
  for (const e of turns) {
    result.set(e, slot)
    slot = (slot + 1) % size
  }
  return result
}

export function offset(center, axis, right, forward) {
  return {
    x: center.x + right * Math.cos(axis) - forward * Math.sin(axis),
    z: center.z - right * Math.sin(axis) - forward * Math.cos(axis),
  }
}
const road = [
  [0, 0],
  [-2.25, 1.0],
  [1.35, 2.1],
  [2.78, 0.35],
]
const wide = [
  [-0.85, -1.25],
  [-2.52, 0.15],
  [-4.6, 1.95],
  [0.35, 2.55],
  [2.75, 0.7],
]
// Recede a towering adversary and lower the horizon. Backing the whole
// camera away to fit the crown would shrink every member of the party.
const throne = [
  [-1.8, -2.4],
  [-3.98, -0.5],
  [-6.67, 1.2],
  [0.4, 1.58],
  [4.7, 5.45],
]
const tall = [
  [-1.15, -2.15],
  [-2.9, 0.15],
  [-1.45, 2.4],
  [0.6, -3.3],
  [1.35, 4.7],
]
export function stagePosition(center, axis, index, battle, portrait, king = false) {
  const slots = battle ? (portrait ? tall : king ? throne : wide) : road
  return offset(center, axis, ...slots[index])
}

// Fit the full visible company in the actual HUD opening using camera-space
// extrema. A separate fit for width keeps phone and ultrawide silhouettes intact.
const forward = new T.Vector3(),
  right = new T.Vector3(),
  up = new T.Vector3(),
  delta = new T.Vector3(),
  center = new T.Vector3()
function margins(width, height, bar, hud) {
  if (!hud) return { top: width <= 900 ? 154 : 110, bottom: Math.max(205, bar + 12), right: 0.035 }
  const short = height < 550 && width >= 560
  // The warning can wrap to a second line on a lethal turn. Leave enough
  // room for one such line at rest so the frame does not pump between turns.
  const minimum = short ? 72 : width <= 675 ? 155 : 112
  return {
    top: Math.max(minimum, hud.warning + 5),
    bottom: Math.max(short ? 76 : 110, bar + (short ? 9 : 20)),
    right: Math.min(0.16, Math.max(hud.company, width <= 675 ? 48 : 84) / width),
  }
}
export function partyView(
  camera,
  field,
  axis,
  pitch,
  width,
  height,
  bottomBar,
  minDistance = 6,
  hud,
) {
  forward.set(
    -Math.sin(axis) * Math.cos(pitch),
    -Math.sin(pitch),
    -Math.cos(axis) * Math.cos(pitch),
  )
  right.set(Math.cos(axis), 0, -Math.sin(axis))
  up.crossVectors(right, forward)
  const origin = field[0].root.position
  const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
  const gap = margins(width, height, bottomBar, hud)
  const top = tan * (1 - (2 * Math.min(height * (hud ? 0.34 : 0.28), gap.top)) / height)
  const bottom = tan * (-1 + (2 * Math.min(height * 0.43, gap.bottom)) / height)
  const half = (tan * width) / height
  const side = half * 0.93
  const farSide = half * (1 - 2 * gap.right)
  let high = -Infinity,
    low = Infinity,
    left = Infinity,
    rightmost = -Infinity
  for (const a of field) {
    delta.copy(a.root.position).sub(origin)
    const depth = delta.dot(forward),
      x = delta.dot(right),
      y = delta.dot(up)
    const scale = a.root.scale.y
    const base = a.data.kind === 'king' ? 4.6 : a.data.kind === 'golem' ? 3.5 : 2.65
    const h = (a.height ?? (hud && !a.data.kind ? 2.14 : base)) * scale
    const r = (a.data.kind ? 1.18 : 0.78) * scale
    high = Math.max(high, y + h * up.y - top * (depth - h * Math.sin(pitch) - r))
    low = Math.min(low, y - 0.08 - bottom * (depth - r))
    // Solve left and right planes separately. Only the right edge has a
    // column of party portraits, so the pan must move as distance changes.
    if (hud && a.reach) {
      // A tall, winged guardian needs horizontal room as it turns. Fit a
      // cylinder to the two side planes without making its head any taller.
      const reach = a.reach * scale
      const near = depth - h * Math.sin(pitch)
      left = Math.min(left, x + side * near - reach * Math.hypot(1, side * Math.cos(pitch)))
      rightmost = Math.max(
        rightmost,
        x - farSide * near + reach * Math.hypot(1, farSide * Math.cos(pitch)),
      )
    } else {
      left = Math.min(left, x - r + side * (depth - r))
      rightmost = Math.max(rightmost, x + r - farSide * (depth - r))
    }
  }
  const distance = Math.max(
    minDistance,
    (high - low) / (top - bottom),
    (rightmost - left) / (side + farSide),
  )
  return {
    distance,
    lift: (high + low - (top + bottom) * distance) / 2,
    pan: (left + rightmost + (side - farSide) * distance) / 2,
  }
}
export function encounterCamera(
  camera,
  field,
  axis,
  width,
  height,
  bar,
  hud = { warning: 0, company: 0 },
) {
  const pitch = width / height < 0.9 ? 0.39 : field.at(-1).data.kind === 'king' ? 0.028 : 0.109
  const view = partyView(camera, field, axis, pitch, width, height, bar, 4.25, hud)
  center
    .copy(field[0].root.position)
    .addScaledVector(up, view.lift)
    .addScaledVector(right, view.pan)
  camera.position.copy(center).addScaledVector(forward, -view.distance)
  camera.lookAt(center)
  return pitch
}

export function encounterEffects(scene, canvas) {
  const normal = new T.Vector3()
  const seal = new T.Group()
  const silver = new T.MeshBasicMaterial({
    color: 0xa5ffdc,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  })
  const gold = new T.MeshBasicMaterial({
    color: 0xffcb81,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.83,
    depthWrite: false,
  })
  for (let i = 0; i < 3; i++) {
    const arc = new T.Mesh(
      new T.RingGeometry(0.64, 0.675, 24, 1, (i * Math.PI * 2) / 3 + 0.12, 1.75),
      silver,
    )
    arc.rotation.x = -Math.PI / 2
    seal.add(arc)
    const vane = new T.Mesh(new T.RingGeometry(0.71, 0.79, 2, 1, (i * Math.PI * 2) / 3, 0.21), gold)
    vane.rotation.x = -Math.PI / 2
    seal.add(vane)
  }
  seal.visible = false
  scene.add(seal)
  // A warm aureole behind the quarry separates its silhouette from distant
  // scenery. Depth testing lets intervening bodies and architecture occlude it.
  const dawn = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;
      void main(){
        vec2 p=(v-.5)*2.;float r=length(p),a=atan(p.y,p.x);
        float soft=pow(max(0.,1.-r),2.);
        float shafts=pow(.5+.5*cos(a*13.+sin(a*5.)*.9),10.)*.20;
        float halo=exp(-abs(r-.48)*135.)*.14*(.55+.45*cos(a*6.));
        gl_FragColor=vec4(vec3(1.,.71,.38),soft*(.22+shafts*.42)+halo*.33);
        #include <colorspace_fragment>
      }`,
    }),
  )
  dawn.visible = false
  scene.add(dawn)
  const veil = document.createElement('div')
  veil.className = 'encounter-curtain'
  veil.setAttribute('aria-hidden', 'true')
  veil.innerHTML = '<i></i><i></i><b>✧</b>'
  canvas.after(veil)
  function enter(reduced) {
    veil.getAnimations({ subtree: true }).forEach((animation) => animation.cancel())
    if (reduced) return
    const timing = { duration: 780, easing: 'cubic-bezier(.22,.68,.19,1)' }
    Array.from(veil.children)
      .slice(0, 2)
      .forEach((el, i) => {
        el.animate(
          [
            { transform: 'translateX(0)', opacity: 1, offset: 0 },
            { transform: 'translateX(0)', opacity: 1, offset: 0.2 },
            { transform: `translateX(${i ? 1 : -1}10%)`, opacity: 0 },
          ],
          timing,
        )
      })
    veil.lastChild.animate(
      [
        { opacity: 0, transform: 'translate(-50%,-50%) scale(.67) rotate(-35deg)' },
        { opacity: 1, offset: 0.22 },
        { opacity: 0, transform: 'translate(-50%,-50%) scale(1.24) rotate(0deg)' },
      ],
      timing,
    )
  }
  function update(fighter, dt, ground, enemy, camera) {
    dawn.visible = !!enemy
    if (enemy) {
      const h = (enemy.height ?? 3) * enemy.root.scale.y
      dawn.quaternion.copy(camera.quaternion)
      dawn.position.set(0, 0, -1.8).applyQuaternion(camera.quaternion).add(enemy.root.position)
      dawn.position.y += h * 0.61
      dawn.scale.setScalar(h * 2.9)
    }
    seal.visible = !!fighter
    if (!fighter) return
    const { x, z } = fighter.root.position
    seal.position.set(x, ground(x, z) + 0.085, z)
    const dx = ground(x + 0.3, z) - ground(x - 0.3, z),
      dz = ground(x, z + 0.3) - ground(x, z - 0.3)
    seal.quaternion.setFromUnitVectors(
      T.Object3D.DEFAULT_UP,
      normal.set(-dx / 0.6, 1, -dz / 0.6).normalize(),
    )
    for (const piece of seal.children) piece.rotation.z += dt * 0.28
  }
  return {
    enter,
    update,
    clear() {
      veil.getAnimations({ subtree: true }).forEach((a) => a.cancel())
      seal.visible = dawn.visible = false
    },
  }
}
