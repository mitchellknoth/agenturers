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

// A counter also names the captain in the public stream. Bind it to the
// preceding action once, never to the last actor remembered from an old poll.
// A truncated poll can still prove a single step in the same encounter.
export function encounterSeats(events, hero, size, previous, reported) {
  const target = (reported ?? previous).target
  const seats = turnSlots(events, hero, target, size, reported, previous?.slot)
  const reply = (e) => e.actor === target && e.target === hero && e.action === 'strike'
  const single =
    !seats.size &&
    previous?.target === target &&
    reported?.turn === previous.turn + 1 &&
    reported.slot === (previous.slot + 1) % size &&
    events.filter(reply).length === 1 &&
    !events.some((e) => e.actor === hero && ['move', 'engage', 'flee', 'party'].includes(e.action))
  let recipient = single ? previous.slot : null
  for (const e of events) {
    if (seats.has(e)) recipient = seats.get(e)
    else if (reply(e)) {
      seats.set(e, recipient)
      recipient = null
    }
  }
  return seats
}

// A whole encounter can resolve between polls. Accepted battle events carry
// the acting public alias independently of either snapshot's battle state.
export function motionSeat(event, members, inferred) {
  if (event.actor !== members[0].id && event.target !== members[0].id) return inferred
  if (event.captainTurn) return 0
  if (!event.companion) return inferred
  const slot = members.findIndex((m, index) => index > 0 && m.name === event.companion)
  return slot < 0 ? null : slot
}

export function offset(center, axis, right, forward) {
  return {
    x: center.x + right * Math.cos(axis) - forward * Math.sin(axis),
    z: center.z - right * Math.sin(axis) - forward * Math.cos(axis),
  }
}
// The camera and the world keep their original anchors. Move only the
// attacking model, and leave a clear landing in front of each occupied seat.
export function sweepRoom(actor, field, axis, portrait) {
  const { x, z } = actor.root.position
  const foe = field.at(-1)
  const dx = foe.root.position.x - x
  const dz = foe.root.position.z - z
  const distance = Math.hypot(dx, dz)
  const buffer = foe.data.kind === 'king' ? 2.32 : 1.68
  let space = Math.min(2.65, distance * 0.52, distance - buffer)
  if (space <= 0) return 0
  const cos = Math.cos(axis),
    sin = Math.sin(axis)
  const across = (dx * cos - dz * sin) / distance
  const radius = portrait ? 1.84 : 1.53
  for (const ally of field) {
    if (ally === actor || ally === foe) continue
    const ax = ally.root.position.x - x,
      az = ally.root.position.z - z
    const along = (ax * dx + az * dz) / distance
    const side = (ax * dz - az * dx) / distance
    // On a low landscape camera, even a clear physical lane can place the
    // leading shoulder over a companion. Reserve projected room for both
    // the torso and the forward lean at contact.
    const lane = ax * cos - az * sin
    if (!portrait && lane > 0 && across > 0.01) {
      // A pilot in the foreground takes up more of a rear seat's lane.
      const nearer = Math.max(0, ax * sin + az * cos)
      const landing = (lane - 0.84 - 0.18 * nearer) / across - 0.61
      space = Math.min(space, Math.max(nearer > 0.01 ? 0.23 : 0.46, landing))
    }
    // Stop at the near intersection of the path and the seat's clearance circle.
    if (along > 0 && Math.abs(side) < radius)
      space = Math.min(space, along - Math.sqrt(radius * radius - side * side))
  }
  return Math.max(0, space)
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
  const short = height < 550 && (width >= 560 || hud.history)
  // The warning can wrap to a second line on a lethal turn. Leave enough
  // room for one such line at rest so the frame does not pump between turns.
  const minimum = short ? 72 : width <= 675 ? 155 : 112
  return {
    top: Math.max(minimum, hud.warning + 5),
    bottom: Math.max(short ? 76 : 110, bar + (short ? 9 : 20)),
    right: hud.history ? 0.035 : Math.min(0.16, Math.max(hud.company, width <= 675 ? 48 : 84) / width),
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
  shot,
) {
  forward.set(
    -Math.sin(axis) * Math.cos(pitch),
    -Math.sin(pitch),
    -Math.cos(axis) * Math.cos(pitch),
  )
  right.set(Math.cos(axis), 0, -Math.sin(axis))
  up.crossVectors(right, forward)
  const origin = field[0].root.position
  const amount = shot?.amount ?? 0
  const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) / camera.zoom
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
    // During an action let the command bar crop the lower leg. Keep
    // faces, the responding guardian and the acting hand in the opening.
    const crop = amount * (a.data.kind ? 0.34 : a === shot?.actor ? 0.57 : 0.86)
    low = Math.min(low, y - 0.08 + crop * up.y - bottom * (depth - r - crop * Math.sin(pitch)))
    // Solve left and right planes separately. Only the right edge has a
    // column of party portraits, so the pan must move as distance changes.
    if (hud && a.reach) {
      // A tall, winged guardian needs horizontal room as it turns. Fit a
      // cylinder to the two side planes without making its head any taller.
      // The shield and outer wings pivot beyond the idle silhouette on
      // the return. Begin opening room during the party's wind-up.
      const reach = (a.reach + 0.5 * (1 - (1 - amount) ** 3)) * scale
      const near = depth - h * Math.sin(pitch)
      left = Math.min(left, x + side * near - reach * Math.hypot(1, side * Math.cos(pitch)))
      rightmost = Math.max(
        rightmost,
        x - farSide * near + reach * Math.hypot(1, farSide * Math.cos(pitch)),
      )
    } else {
      const room = !a.data.kind && a !== shot?.actor ? r - 0.47 * amount : r
      left = Math.min(left, x - room + side * (depth - room))
      rightmost = Math.max(rightmost, x + r - farSide * (depth - r))
    }
  }
  const distance = Math.max(
    minDistance,
    (high - low) / (top - bottom),
    (rightmost - left) / (side + farSide),
  )
  const panRoom = (left - rightmost + (side + farSide) * distance) / 2
  return {
    distance,
    lift: (high + low - (top + bottom) * distance) / 2,
    pan:
      (left + rightmost + (side - farSide) * distance) / 2 +
      Math.min(0.53, Math.max(0, panRoom)) * amount * (shot?.gaze ?? 0),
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
  shot,
) {
  const pitch = width / height < 0.9 ? 0.39 : field.at(-1).data.kind === 'king' ? 0.028 : 0.109
  // Change the camera, not the stage. The distant vista and the sun
  // remain anchored to the original axis and pitch for the whole exchange.
  const amount = shot?.amount ?? 0
  const hold = width / height >= 0.9 && field.length === 5 && shot?.actor === field[0]
  const steer = ((hold && shot.follow != null ? shot.follow : shot?.gaze) ?? 0) * amount
  const zoom = 1 + 0.14 * amount
  if (zoom !== camera.zoom) {
    camera.zoom = zoom
    camera.updateProjectionMatrix()
  }
  const view = partyView(
    camera,
    field,
    axis - 0.046 * steer,
    pitch - 0.026 * amount,
    width,
    height,
    bar,
    4.25,
    hud,
    shot,
  )
  center
    .copy(field[0].root.position)
    .addScaledVector(up, view.lift)
    .addScaledVector(right, view.pan)
  camera.position.copy(center).addScaledVector(forward, -view.distance)
  camera.lookAt(center)
  return pitch
}

// A single analytic decal per actor. The party compass has three luminous
// points, the opposing crown has six. Derivatives keep the far rim legible
// at the grazing angle of the desktop camera.
function turnMark(foe) {
  const material = new T.ShaderMaterial({
    uniforms: {
      ink: { value: new T.Color(foe ? 0xff7955 : 0x5af7e3) },
      points: { value: foe ? 6 : 3 },
      clock: { value: 0 },
    },
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float clock,points;
      uniform vec3 ink;
      varying vec2 coord;
      float stroke(float d,float w,float px) {
        return 1.-smoothstep(max(0.,w-.48*px),w+.55*px,abs(d));
      }
      void main() {
        float r=length(coord), px=max(.0001,fwidth(r));
        float a=atan(coord.y,coord.x+.00001)+clock;
        float tick=abs(sin(points*a*.5))*2./points;
        float ray=abs(sin(points*2.*a))*.5/points;
        float needle=abs(r-.81)+1.65*tick;
        float arrow=stroke(needle-.124,.013,px)+.84*stroke(needle,.071,px);
        float markers=stroke(ray,.007,px)*stroke(r-.739,.041,px);
        float rim=stroke(r-.80,.012,px)+.64*stroke(r-.68,.007,px);
        float line=rim*smoothstep(.055,.12,tick)+markers*.68+arrow;
        float glow=exp(-abs(r-.79)*16.);
        vec3 light=mix(ink,vec3(1.,.85,.51),min(1.,arrow));
        gl_FragColor=vec4(light*(1.12+.42*glow),min(.97,line+.38*glow));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  })
  const disk = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  disk.rotation.x = -Math.PI / 2
  disk.renderOrder = 1
  disk.visible = false
  return disk
}

export function encounterEffects(scene, canvas) {
  const seal = turnMark(false)
  const crown = turnMark(true)
  scene.add(seal, crown)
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
  function update(fighter, dt, enemy, camera) {
    dawn.visible = !!enemy
    crown.visible = !!enemy?.data.hp
    if (enemy) {
      const h = (enemy.height ?? 3) * enemy.root.scale.y
      dawn.quaternion.copy(camera.quaternion)
      dawn.position.set(0, 0, -1.8).applyQuaternion(camera.quaternion).add(enemy.root.position)
      dawn.position.y += h * 0.61
      dawn.scale.setScalar(h * 2.9)
      crown.position.copy(enemy.root.position).y += 0.026
      crown.scale.setScalar(1.35 * Math.sqrt(enemy.root.scale.y))
      crown.material.uniforms.clock.value -= dt * 0.095
    }
    seal.visible = !!fighter
    if (!fighter) return
    seal.position.copy(fighter.shade.position).y = fighter.root.position.y + 0.026
    seal.material.uniforms.clock.value += dt * 0.22
  }
  return {
    enter,
    update,
    clear() {
      veil.getAnimations({ subtree: true }).forEach((a) => a.cancel())
      seal.visible = crown.visible = dawn.visible = false
    },
  }
}
