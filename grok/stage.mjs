import * as T from 'three'
import { technique, beatLength, timing } from './actors/combat.mjs'
import { strikeEffects } from './actors/strikes.mjs'
import { watchfireEffects } from './actors/watchfire.mjs'
import { contact, sigil } from './ornaments.mjs'
import { createActor } from './actors.mjs'
import { loadFacePaint } from './actors/face-paint.mjs'
import faces from './art/faces.webp'
import { loadVestments } from './actors/vestments.mjs'
import hems from './art/hems.webp'
import sleeves from './art/sleeves.webp'
import coats from './art/vestments.webp'
import mantles from './art/mantles.webp'
import horizon from './art/highlands.jpg'
import { landscape, elevation } from './land.mjs'
import {
  aimYaw,
  combatView,
  fieldOfView,
  homeYaw,
  stageOpponent,
  stageParty,
  travelPitch,
} from './framing.mjs'
import { turnTrack } from './turn-track.mjs'
import { townStage } from './town-stage.mjs'
import { sigilApparition } from './actors/apparition.mjs'
import { bridgePup } from './actors/bridge-pup.mjs'
import { dialogueShot } from './dialogue-stage.mjs'
import { inspectionTurn } from './inspection-turn.mjs'
import { companyStride, exchangeReady } from './travel.mjs'
import {
  blocksSightline,
  openingPortrait,
  partyPortrait,
  closePartyPortrait,
  portraitLens,
  roadLens,
  followYaw,
  heading,
} from './lenses.mjs'
import {
  company,
  encounterSeats,
  motionSeat,
  stagePosition,
  sweepRoom,
  encounterEffects,
  encounterCamera,
  partyView,
} from './encounter.mjs'
import './encounter.css'
import { beacons } from './beacons.mjs'
import { hunts } from './regions.mjs'

const eliteNames = new Map(hunts.map((h) => [h.id, h.name]))
const V = (...a) => new T.Vector3(...a)
const { clamp, damp } = T.MathUtils
const motion = matchMedia('(prefers-reduced-motion:reduce)')
export function stage(canvas, labels, onPoint, onBeat) {
  // Reuse the landscape texture without WebGL. An inline
  // CSS URL would ship the full panorama a second time in the MCP card.
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
  if (!gl) {
    canvas.style.backgroundImage = 'url("' + horizon + '")'
    return null
  }
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true })
  renderer.shadowMap.enabled = true
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(fieldOfView, 1, 0.08, 300)
  const charge = sigil()
  const land = landscape(scene, charge.material.map),
    signals = beacons(scene, elevation),
    ceremony = encounterEffects(scene, canvas),
    actors = new Map(),
    fx = strikeEffects(scene),
    watchfire = watchfireEffects(scene),
    impacts = new Map(),
    replay = []
  let pup, apparition
  let encounterReady = 0
  let playbackTime = 0
  const ring = new T.Mesh(
    new T.RingGeometry(1.1, 1.18, 48),
    new T.MeshBasicMaterial({ color: 0xff6338, side: T.DoubleSide }),
  )
  ring.rotation.x = -Math.PI / 2
  scene.add(ring)
  charge.scale.setScalar(0.76)
  charge.material.color.setHex(0xff5938)
  const ward = charge.clone()
  ward.material = charge.material.clone()
  ward.material.color.setHex(0x60e9ff)
  ward.scale.setScalar(0.45)
  scene.add(charge, ward)
  let guarding = false
  const light = new T.PointLight(0xff9e54, 0, 7)
  scene.add(light)
  const shadow = contact()
  const ray = new T.Raycaster()
  const bearing = document.getElementById('bearing')
  let dirty = true
  const invalidate = () => {
    dirty = true
  }
  let paintJobs = 2
  const painted = () => {
    if (--paintJobs === 0) invalidate()
  }
  loadFacePaint(faces, painted)
  loadVestments([coats, mantles, sleeves, hems], painted)
  let dialogue, court
  document.addEventListener('visibilitychange', () => dialogue?.pause())
  let lastReduced = motion.matches
  document.fonts.ready.then(invalidate)
  T.DefaultLoadingManager.onLoad = invalidate
  let preview = true,
    detail = '',
    follow = true,
    magnification = 1,
    hero = '',
    target = '',
    yaw = 0,
    desiredYaw = 0,
    orbit = 0.15,
    pitch = orbit,
    route,
    formation,
    battle,
    acting,
    finishAfter,
    members = [],
    field = [],
    previousSelf,
    town = null,
    roadAxis = homeYaw,
    battleAxis = 0,
    finish,
    manualOrbit = false,
    lift = 0,
    pan = 0,
    pullback = 0,
    bar = 0,
    zoom = 10,
    drag,
    start,
    last = 0,
    shake = 0
  const turntable = inspectionTurn()
  const crown = V(),
    opponent = V(),
    companion = V()
  const closeView = () =>
    follow &&
    !preview &&
    !battle &&
    !watchingHistory &&
    !formation &&
    !route &&
    actors.get(hero)?.data.hp
  function sampleActor(actor, dt, moving = false, distance) {
    const stepping =
      battle && !preview && acting?.a === actor && acting.style === 'sweep' && !motion.matches
    const span = stepping ? sweepRoom(actor, field, battleAxis, camera.aspect < 0.9) : 0
    const forward = actor.update(dt, moving, distance, !!battle && !preview, span)
    if (forward) {
      // Offset the ground mark without disturbing formation or camera anchors.
      const { position, rotation } = actor.root
      actor.shade.position.x = position.x + forward * Math.sin(rotation.y)
      actor.shade.position.z = position.z + forward * Math.cos(rotation.y)
    }
  }
  // A fight uses a level stage. Keep all contact points, rigs and effects
  // on that surface without ever writing to the hero's world coordinates.
  let terraceHeight = 0
  const ground = (x, z) => (battle ? terraceHeight : elevation(x, z))
  function faceEncounter() {
    const enemy = actors.get(target)
    for (const d of members) {
      const actor = actors.get(d.id)
      actor.root.rotation.y = Math.atan2(
        enemy.destination.x - actor.destination.x,
        enemy.destination.z - actor.destination.z,
      )
    }
    const active = actors.get(members[battle.slot]?.id ?? hero)
    enemy.root.rotation.y = Math.atan2(
      active.destination.x - enemy.destination.x,
      active.destination.z - enemy.destination.z,
    )
  }
  let pendingSize = true
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    pendingSize = false
    const wasPortrait = camera.aspect < 0.9
    camera.aspect = w / h
    if (battle && previousSelf && wasPortrait !== camera.aspect < 0.9) {
      const king = actors.get(target)?.data.kind === 'king'
      for (const a of field) {
        const index = a.data.kind ? 4 : (a.data.partySlot ?? 0)
        a.destination = stagePosition(
          previousSelf,
          battleAxis,
          index,
          true,
          camera.aspect < 0.9,
          king,
        )
        const { x, z } = a.destination
        a.root.position.set(x, ground(x, z), z)
      }
      faceEncounter()
    }
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio, Math.sqrt(1900000 / (w * h))))
    renderer.setSize(w, h, false)
    camera.updateProjectionMatrix()
  }
  // Measure on layout changes, never in the animation loop. The warning and
  // portrait strip are outside the flow of the bottom command bar.
  const hud = { warning: 0, company: 0 }
  const actions = document.getElementById('battle')
  const warning = document.getElementById('focus')
  const companyButton = document.getElementById('company')
  function measure() {
    const frame = canvas.getBoundingClientRect()
    bar = actions.getBoundingClientRect().height
    hud.warning = Math.max(0, warning.getBoundingClientRect().bottom - frame.top)
    hud.company = Math.max(0, frame.right - companyButton.getBoundingClientRect().left)
    invalidate()
  }
  const measureHUD = new ResizeObserver(measure)
  for (const element of [canvas, actions, warning, companyButton]) measureHUD.observe(element)
  // Changing the WebGL backing size clears it. Keep the last composition
  // until a draw can immediately replace it, even on a paused frame.
  new ResizeObserver(() => {
    pendingSize = true
    invalidate()
  }).observe(canvas)
  function remove(id) {
    const a = actors.get(id)
    a.tag.remove()
    scene.remove(a.shade)
    a.dispose()
    actors.delete(id)
  }
  function entity(data, prepared) {
    if (actors.get(data.id)?.dead && data.hp) remove(data.id)
    if (!actors.has(data.id)) {
      const a = prepared ?? createActor(data.kind || data.role, data.name, data.id)
      a.root.traverse((part) => {
        if (part.isMesh && part.material.isMeshStandardMaterial) part.castShadow = true
      })
      a.tag = document.createElement('span')
      a.shade = shadow.clone()
      if (preview) a.shade.scale.set(0.4, 0.36, 1)
      a.tag.className = data.kind ? 'foe' : 'friend'
      a.tag.hidden = true
      labels.append(a.tag)
      a.root.position.set(data.x, elevation(data.x, data.z), data.z)
      scene.add(a.root, a.shade)
      actors.set(data.id, a)
    }
    const a = actors.get(data.id)
    if (data.role) a.setSigil(data.sigil ?? null)
    a.data = data
    a.tag.textContent = (eliteNames.get(data.id) || data.kind || data.name) + ' · ' + data.level
    a.tag.classList.toggle('elite', eliteNames.has(data.id))
    return a
  }
  let onImpact,
    watchingHistory = false,
    frozen = false,
    cut = false
  // Capture only a rendered inspection frame. The default WebGL drawing
  // buffer is discarded after presentation and can be blank between frames.
  let pendingPhoto
  function cancelPhoto() {
    pendingPhoto?.ready(null)
    pendingPhoto = null
  }
  function turnPreview(amount, direct = false) {
    // Finish the selected view for the export before applying new input.
    if (pendingPhoto) pendingPhoto.after.push([amount, direct])
    else if (direct) turntable.drag(amount)
    else turntable.step(amount, performance.now(), motion.matches)
    invalidate()
  }
  // Notify the spectator only when the animated seat or action changes.
  // A watch poll can carry several turns ahead of the playback clock.
  let shownBeat = null
  function showBeat(next) {
    if (next === shownBeat) return
    shownBeat = next
    onBeat?.(
      next && {
        hero,
        target: battle.target,
        slot: next.a.data.partySlot ?? 0,
        action: next.counter ? 'counter' : next.action,
        signal: next.signal,
      },
    )
  }
  function resetShot() {
    showBeat(null)
    watchfire.clear()
    if (camera.zoom !== 1) {
      camera.zoom = 1
      camera.updateProjectionMatrix()
    }
    for (const tag of impacts.keys()) tag.remove()
    impacts.clear()
    acting = null
  }
  function resetScene(history) {
    dialogue = undefined
    apparition?.clear()
    court?.clear()
    resetShot()
    cancelPhoto()
    turntable.reset()
    dirty = true
    drag = start = null
    detail = ''
    route = null
    pitch = orbit
    manualOrbit = false
    formation = null
    battle = finish = finishAfter = previousSelf = null
    members = []
    town = null
    field = []
    roadAxis = homeYaw
    ceremony.clear()
    onImpact = null
    hud.history = watchingHistory = history
    frozen = false
    cut = true
    for (const id of actors.keys()) remove(id)
    labels.replaceChildren()
    fx.clear()
    signals.setHunts(null)
    land.setLights(null)
    replay.length = 0
    encounterReady = 0
    playbackTime = shake = light.intensity = 0
    lift = pan = pullback = 0
  }
  function roster(role, name, companions) {
    const others =
      companions ?? ['warden', 'seer', 'ranger'].filter((r) => r !== role).map((role) => ({ role }))
    const lineup = [
      { role, name },
      ...others.filter((p) => p.name !== name || p.role !== role).slice(0, 3),
    ]
    // Clone before retiring the previous lineup. When only a seat changes,
    // the other pilots retain their geometry, material and baked hair mask.
    const rigs = lineup.map((p) => createActor(p.role, p.name))
    resetScene(false)
    preview = true
    camera.zoom = 1.8
    camera.updateProjectionMatrix()
    hero = 'main'
    const { offsets } = openingPortrait(lineup.length, canvas.clientWidth, canvas.clientHeight)
    lineup.forEach(({ role, name }, i) => {
      const { x, z, yaw } = offsets[i]
      const a = entity(
        {
          id: i ? 'seat/' + i : hero,
          role,
          name,
          x,
          z,
          hp: 1,
        },
        rigs[i],
      )
      a.root.rotation.y = i ? yaw : 0
      for (const side of [-1, 1]) a.root.getObjectByName('grip' + side).visible = false
    })
  }
  function setWorld(s, id, events, notifyImpact) {
    onImpact = notifyImpact
    dirty = true
    if (preview) {
      cancelPhoto()
      turntable.reset()
      detail = ''
      drag = start = null
      yaw = desiredYaw = homeYaw
      lift = pan = pullback = 0
      apparition?.clear()
      preview = false
      camera.zoom = 1
      camera.updateProjectionMatrix()
    }
    if (route && !s.hunts?.some((h) => h.id === route.id && h.hp && h.contributors)) route = null
    const lastBattle = battle
    const incoming = s.battle && s.enemies.some((e) => e.id === s.battle.target) ? s.battle : null
    const finishing =
      !incoming &&
      lastBattle &&
      s.enemies.some((e) => e.id === lastBattle.target) &&
      (finish ||
        events.some(
          (e) =>
            (e.target === lastBattle.target && e.actor === s.self.id) ||
            (e.actor === lastBattle.target && e.target === s.self.id),
        )) &&
      !events.some((e) => e.actor === s.self.id && ['move', 'flee', 'party'].includes(e.action))
    finish = finishing ? { s, id, notifyImpact } : null
    battle = incoming || (finishing ? lastBattle : null)
    // Hold road markers until the last staged counter clears, even after
    // the incoming snapshot has returned to exploration.
    signals.setHunts(watchingHistory || battle ? null : s.hunts)
    land.setLights(watchingHistory || battle ? null : s.keepLight?.state)
    const changed = lastBattle?.target !== battle?.target
    members = company(s)
    town = s.town
    if (previousSelf && Math.hypot(s.self.x - previousSelf.x, s.self.z - previousSelf.z) > 0.1)
      roadAxis = Math.atan2(previousSelf.x - s.self.x, previousSelf.z - s.self.z)
    previousSelf = s.self
    if (battle) terraceHeight = elevation(s.self.x, s.self.z)
    if (changed) {
      resetShot()
      encounterReady = 0
      finishAfter = null
      if (battle) {
        const enemy = s.enemies.find((e) => e.id === battle.target)
        battleAxis = Math.atan2(s.self.x - enemy.x, s.self.z - enemy.z) + 1.03
        route = null
        // Scrubbing a recording should land directly on the fighter.
        ceremony.enter(motion.matches || watchingHistory)
      } else ceremony.clear()
      cut = true
    }
    guarding = s.tactics?.guarding
    target = battle?.target ?? id
    hero = s.self.id
    const foe = s.enemies.find((e) => e.id === id && e.inRange && e.hp && e.hp < e.maxHp)
    if (!foe) formation = null
    else {
      const axis = aimYaw(s.self, stageOpponent(s.self, foe), camera.aspect)
      // Ignore small changes in the guardian's idle orbit between polls.
      if (formation?.id !== id || Math.cos(axis - formation.axis) < 0.96) formation = { id, axis }
    }
    const king = battle && s.enemies.some((d) => d.id === target && d.kind === 'king')
    const arrivals = stageParty(s.self, s.players, formation?.axis)
    const companions = members.slice(1).map((d, i) => ({
      ...d,
      ...stagePosition(s.self, town && !follow ? desiredYaw : roadAxis, i + 1, false, false),
    }))
    const entries = [s.self, ...companions, ...arrivals, ...s.enemies]
    const keep = new Set(entries.map((d) => d.id))
    for (const d of entries) {
      const slot = d.id === hero ? 0 : d.partySlot
      const inEncounter = battle && (slot != null || d.id === target)
      const pos = inEncounter
        ? stagePosition(s.self, battleAxis, slot ?? 4, true, camera.aspect < 0.9, king)
        : d.kind && (d.id === target || !d.hp)
          ? stageOpponent(s.self, d)
          : d
      const entering = !actors.has(d.id) || (actors.get(d.id).dead && d.hp)
      const a = entity(d)
      // Travel poses have open hands. Bring the class gear out with the
      // encounter and keep it through the last hit, including a replay.
      if (d.role) {
        const equipped = !!battle || !s.party
        if (a.equipped !== equipped) {
          for (const side of [-1, 1]) a.root.getObjectByName('grip' + side).visible = equipped
          a.equipped = equipped
        }
      }
      a.destination = pos
      a.root.scale.setScalar(inEncounter && d.kind ? (eliteNames.has(d.id) ? 1.28 : 1.12) : 1)
      if (entering || (changed && (slot != null || d.kind)))
        a.root.position.set(pos.x, ground(pos.x, pos.z), pos.z)
      if (!d.hp && !a.dead) {
        a.dead = true
        a.dying = true
      }
      if (d.kind && (!a.faced || watchingHistory))
        a.root.rotation.y = Math.atan2(s.self.x - pos.x, s.self.z - pos.z)
      if (!a.faced && d.id === hero) {
        a.root.rotation.y = Math.PI + yaw
        a.faced = true
      }
    }
    // The equipped field rigs now own their references to the pilot assets.
    for (const k of actors.keys()) if (!keep.has(k)) remove(k)
    if (battle) faceEncounter()
    else
      for (const d of companions) {
        const companion = actors.get(d.id)
        companion.roadYaw = roadAxis + Math.PI
        if (!companion.faced || motion.matches) companion.root.rotation.y = companion.roadYaw
      }
    field = members.map((d) => actors.get(d.id))
    if (battle) field.push(actors.get(target))
    const seats = battle && !watchingHistory
      ? encounterSeats(events, hero, members.length, lastBattle, incoming) : null
    const involvesHero = (event) => event.actor === hero || event.target === hero
    for (const e of events) {
      if (battle && !involvesHero(e)) continue
      // Each history shot already resolves the exact pilot, even on turn
      // one. Live turns still use the public event and slot evidence.
      const slot = watchingHistory && battle ? 0 : motionSeat(e, members, seats?.get(e))
      // Leave an ambiguous counter on the wide shot. The HUD reports the
      // shared HP change without assigning a reaction to the wrong pilot.
      if (slot === null) continue
      const pilot = members[slot]
      const member = !!pilot && e.actor === hero
      const a = actors.get(member ? pilot.id : e.actor)
      const b = actors.get(pilot && e.target === hero ? pilot.id : e.target)
      if (!a || !b || e.action === 'move') continue
      const nearby = (actor) => Math.hypot(actor.data.x - s.self.x, actor.data.z - s.self.z) < 34
      if (!nearby(a) && !nearby(b)) continue
      if (replay.length >= 12) {
        const remote = replay.findIndex((v) => !involvesHero(v.e))
        if (!involvesHero(e) && remote < 0) continue
        if (remote >= 0) replay.splice(remote, 1)
        else {
          const old = replay.shift()
          if (
            valid(old.b) &&
            old.a !== old.b &&
            technique(old.a.data.kind || old.a.data.role, old.e.action)
          )
            showDamage(old.b.root.position.clone().add(V(0, 1.2, 0)), old.e.amount, true)
        }
      }
      replay.push({ a, b, e, member })
    }
  }
  const valid = (a) => actors.get(a.data.id) === a
  function placeDamage(tag, point) {
    const [x, y, out] = project(point)
    tag.hidden = out
    // The independent CSS translate carries the upward drift.
    tag.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
  }
  function showDamage(pos, amount, reduced) {
    if (preview) return
    const tag = document.createElement('b')
    tag.textContent = '−' + amount
    if (reduced) tag.style.animation = 'none'
    // The effect keeps tracking the moving chest. Freeze the point at
    // contact and reproject it each frame while the camera is travelling.
    if (battle) impacts.set(tag, pos.clone())
    else placeDamage(tag, pos)
    labels.append(tag)
    setTimeout(() => {
      impacts.delete(tag)
      tag.remove()
    }, 750)
  }
  function replayEvents(dt, reduced) {
    playbackTime += dt
    const waiting = new Set()
    let waitingEncounter = false
    for (let i = 0; i < replay.length;) {
      const { a, b, e, member } = replay[i]
      if (!valid(a) || !valid(b)) {
        replay.splice(i, 1)
        continue
      }
      const encounterAction =
        battle && (member || (a.data.id === battle.target && e.target === hero))
      // Concurrent fights may play together. Keep dependent actions in arrival order.
      if (
        !reduced &&
        ((encounterAction && (waitingEncounter || encounterReady > playbackTime)) ||
          a.busyUntil > playbackTime ||
          b.busyUntil > playbackTime ||
          waiting.has(a) ||
          waiting.has(b) ||
          (a !== b &&
            !exchangeReady(a.root.position, b.root.position, a.destination, b.destination)) ||
          !fx.available())
      ) {
        if (encounterAction) waitingEncounter = true
        waiting.add(a)
        waiting.add(b)
        i++
        continue
      }
      replay.splice(i, 1)

      const kind = a.data.kind || a.data.role
      const style = a !== b && technique(kind, e.action)
      const beat = beatLength(style, e.action)
      if (!reduced && beat) {
        if (encounterAction) {
          encounterReady = playbackTime + beat
          a.busyUntil = b.busyUntil = encounterReady
          const next = replay[i]
          const linked = member
            ? next?.a.data.id === battle.target && next.b === a && next.e.action === 'strike'
            : acting?.linked &&
              !acting.counter &&
              acting.a === b &&
              playbackTime - acting.until <= 0.1
          acting = {
            a: member ? a : b,
            style,
            action: e.action,
            signal: member && e.action === 'guard' ? e.signal : undefined,
            counter: !member,
            linked,
            // The pose and flight already consume dt on this first frame.
            start: playbackTime - dt,
            until: encounterReady,
          }
        } else if (style) {
          // Recorded theater shots and free-roaming fights use their original contact clock.
          const { windup, travel } = timing(style)
          a.busyUntil = b.busyUntil = playbackTime + windup + travel + 0.035
        }
      }
      if (style) {
        const diff = b.root.position.clone().sub(a.root.position)
        a.root.rotation.y = Math.atan2(diff.x, diff.z)
        a.faced = true
        if (reduced) {
          showDamage(b.root.position.clone().add(V(0, 1.2, 0)), e.amount, true)
        } else {
          fx.start(a, b, style, e.amount)
        }
      }
      if (!reduced) {
        a.play(e.action === 'attune' ? 'level' : e.action)
        if (e.action === 'guard' && e.actor === hero && (member || watchingHistory))
          watchfire.start(a, e.signal)
      }
    }
  }
  const center = V()
  const heightOf = (actor) =>
    actor.height ?? (actor.data.kind === 'king' ? 4.6 : actor.data.kind === 'golem' ? 3.35 : 2.65)
  function project(pos) {
    const p = pos.clone().project(camera)
    return [
      (0.5 + 0.5 * p.x) * canvas.clientWidth,
      (0.5 - 0.5 * p.y) * canvas.clientHeight,
      p.z > 1 || p.z < 0,
    ]
  }
  function frame(now) {
    requestAnimationFrame(frame)
    if (now - last >= 1000 / (motion.matches ? 24 : 48)) draw(now)
  }
  function draw(now) {
    if (paintJobs || document.hidden) return
    // A preference change during a blink needs one open-eyed frame even
    // when the viewport and scene are unchanged. Check before skipping.
    const reduced = motion.matches
    if (reduced !== lastReduced) {
      lastReduced = reduced
      dialogue?.pause()
      if (reduced) for (const actor of actors.values()) sampleActor(actor, 3)
      invalidate()
    }
    if ((reduced || frozen) && !dirty) return
    dirty = false
    const dt = frozen ? 0 : Math.min(0.09, (now - last) * 0.001)
    last = now
    const player = actors.get(hero)
    if (!player) return
    if (pendingSize) resize()
    if (watchingHistory && dialogue) {
      // A scripted cut owns the screen until the replay clock advances to
      // the recorded move. Don't start a swing or counter behind the face.
      playbackTime += dt
      const take = dialogue.frame(playbackTime * 1000, reduced, canvas.clientWidth, canvas.clientHeight)
      court.draw(renderer, take, camera.aspect, reduced ? 0 : dt)
      return
    }
    if (reduced) {
      acting = null
      watchfire.clear()
      fx.finishStatic(valid, (b, amount) =>
        showDamage(b.root.position.clone().add(V(0, 1.2, 0)), amount, true),
      )
      shake = 0
      light.intensity = 0
    }
    replayEvents(dt, reduced)
    // Use the clock of the rendered line. If its director cuts, sample
    // the new actor now so a caption never leads its face by one frame.
    let take = dialogue?.frame(now, reduced, canvas.clientWidth, canvas.clientHeight)
    if (take && !reduced && dialogue.advance?.(take.seconds))
      take = dialogue?.frame(now, reduced, canvas.clientWidth, canvas.clientHeight)
    const shot = preview && take
    if (pup) pup.root.visible = false
    if (shot?.sigil) apparition ??= sigilApparition(scene)
    apparition?.pose(shot?.sigil)
    const start = player.root.position
    const end = player.destination
    let stride
    if (!preview && !reduced && end) {
      if (Math.hypot(end.x - start.x, end.z - start.z) >= 4) player.hunting = true
      if (player.hunting) stride = companyStride(start, end, dt)
    }
    player.hunting = !!stride && stride.progress < 1
    for (const a of actors.values()) {
      const p = a.root.position,
        d = a.data
      if (town && !battle && d.partySlot != null)
        a.destination = stagePosition(
          player.destination,
          follow ? roadAxis : desiredYaw,
          d.partySlot,
          false,
          false,
        )
      const point = a.destination ?? d
      const dx = point.x - p.x,
        dz = point.z - p.z,
        dist = Math.hypot(dx, dz)
      const moving = !preview && dist > 0.02
      let distance = 0
      if (moving) {
        const shared =
          a === player ? stride?.progress : d.role ? stride?.follow(p, point) : undefined
        const snap = reduced || (a !== player && shared === undefined && dist > 22)
        const progress = snap ? 1 : (shared ?? Math.min(1, (dt * 3.25) / dist))
        distance = snap ? 0 : dist * progress
        p.x += dx * progress
        p.z += dz * progress
        if (!d.kind && dist > 0.25 && !(a.busyUntil > playbackTime)) {
          const heading = Math.atan2(dx, dz)
          const gap = heading - a.root.rotation.y
          a.root.rotation.y +=
            snap || battle
              ? gap
              : Math.atan2(Math.sin(gap), Math.cos(gap)) * (1 - Math.exp(-18 * dt))
          a.faced = true
        }
      }
      if (!moving && !preview && !battle && d.partySlot != null && a.roadYaw != null) {
        const gap = a.roadYaw - a.root.rotation.y
        a.root.rotation.y +=
          Math.atan2(Math.sin(gap), Math.cos(gap)) * (reduced ? 1 : 1 - Math.exp(-9 * dt))
      }
      p.y = preview ? 0.1 : ground(p.x, p.z)
      a.shade.position.set(p.x, p.y + (preview || battle ? 0.01 : 0.06), p.z)
      if (battle || preview) a.shade.rotation.set(-Math.PI / 2, 0, 0)
      else {
        // Tilt the contact patch to the local slope instead of slicing through hills.
        const dx = elevation(p.x + 0.5, p.z) - elevation(p.x - 0.5, p.z)
        const dz = elevation(p.x, p.z + 0.5) - elevation(p.x, p.z - 0.5)
        a.shade.rotation.set(-Math.PI / 2 - Math.atan(dz), -Math.atan(dx), 0)
      }
      if (a.dying && !fx.pending(a) && !replay.some((v) => v.a === a || v.b === a)) {
        a.play('die')
        a.dying = false
        a.shade.visible = false
      }
      const onField = shot
        ? !!shot.mark(d.name)
        : detail && detail !== 'party' && detail !== 'party-close'
          ? a === player
          : !battle || a === player || d.partySlot != null || d.id === target
      a.shade.visible = onField && !a.dead
      if (
        onField &&
        (a === player || p.distanceToSquared(player.root.position) < 1156 || preview)
      ) {
        a.root.visible = true
        if (!preview) sampleActor(a, reduced ? 0 : dt, moving, reduced ? 0 : distance)
      } else a.root.visible = false
      if (reduced && a.dead) a.root.visible = false
    }
    let terraceRise = 0
    if (preview) {
      const turn = shot ? 0 : turntable.sample(now, reduced || pendingPhoto?.after.length)
      const width = canvas.clientWidth,
        height = canvas.clientHeight
      // A portrait can be requested after rotation but before ResizeObserver
      // has updated the drawing buffer. Match the frame that is being saved.
      if (pendingPhoto && !turntable.moving) {
        const size = renderer.getSize(new T.Vector2())
        if (size.x !== width || size.y !== height) resize()
      }
      const lens =
        shot ||
        (!detail
          ? openingPortrait(actors.size, width, height)
          : detail === 'party'
            ? partyPortrait(actors.size, width, height, turn)
            : detail === 'party-close'
              ? closePartyPortrait(actors.size, width, height, turn)
              : portraitLens(detail, width, height))
      terraceRise = lens.rise ?? 0
      if (camera.zoom !== lens.zoom) {
        camera.zoom = lens.zoom
        camera.updateProjectionMatrix()
      }
      camera.position.set(0, lens.center, lens.distance)
      camera.lookAt(0, lens.center, 0)
      let seat = 0
      for (const a of actors.values()) {
        if (!a.root.visible) continue
        const mark = shot?.mark(a.data.name)
        const { x, z, yaw, lift = 0 } = mark ?? lens.offsets?.[seat] ?? { x: 0, z: 0, yaw: 0 }
        a.root.position.set(x, 0.1 + lift, z)
        a.shade.position.set(x, 0.11 + lift, z)
        a.root.rotation.y = detail || shot ? turn + yaw : a === player ? turn : yaw
        // The drape springs should see this frame's change of heading.
        sampleActor(a, reduced ? 0 : dt)
        a.poseForRoster(lens.offsets ? seat : undefined, actors.size, mark?.acting)
        if (shot?.puppy && mark && !mark.acting.listen) {
          pup ??= bridgePup(scene)
          pup.pose(a.root.getObjectByName('facePaint'), shot.puppy)
        }
        seat++
      }
    } else if (battle) {
      const enemy = actors.get(target)
      const pitch = encounterCamera(
        camera,
        field,
        battleAxis,
        canvas.clientWidth,
        canvas.clientHeight,
        bar,
        hud,
        !reduced && acting && valid(acting.a) ? turnTrack(acting, playbackTime) : undefined,
      )
      land.aimArena(camera, battleAxis, pitch, player.root.position, enemy.root.position)
      ring.position.copy(enemy.root.position).y += 0.09
    } else {
      center.copy(player.root.position).y += 1.07
      const goal = route
        ? travelPitch(orbit, Math.hypot(route.x - center.x, route.z - center.z))
        : orbit
      pitch = reduced || cut ? goal : damp(pitch, goal, 8, dt)
      const angle = desiredYaw - yaw
      yaw +=
        Math.atan2(Math.sin(angle), Math.cos(angle)) * (reduced || cut ? 1 : 1 - Math.exp(-dt * 7))
      const foe = actors.get(target)
      let view = combatView({
        player: player.root.position,
        foe:
          foe && (watchingHistory || (!foe.dead && eliteNames.has(target)))
            ? foe.root.position
            : null,
        crown: foe && heightOf(foe),
        history: watchingHistory,
        yaw,
        pitch,
        zoom: zoom + (members.length > 1 ? 2.6 : 0),
        width: canvas.clientWidth,
        height: canvas.clientHeight,
        bar,
      })
      if (closeView()) {
        view = roadLens(canvas.clientWidth, canvas.clientHeight, bar, magnification)
      } else if (members.length > 1 && !formation) {
        const fit = partyView(
          camera,
          field,
          yaw,
          pitch,
          canvas.clientWidth,
          canvas.clientHeight,
          bar,
          view.distance,
        )
        // Exploration orbits around a point already raised above the leader's feet.
        view = { distance: fit.distance, pan: fit.pan, lift: fit.lift - 1.07 * Math.cos(pitch) }
      }
      const ease = (a, b) => (reduced || cut ? b : damp(a, b, 9, dt))
      pan = ease(pan, view.pan)
      lift = ease(lift, view.lift)
      pullback = ease(pullback, view.distance - zoom)
      cut = false
      // Translate both ends along the camera's own right/up axes. Orbit
      // direction stays fixed, so drag and ray picking still agree.
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw)
      center.x += pan * cos - lift * Math.sin(pitch) * sin
      center.z -= pan * sin + lift * Math.sin(pitch) * cos
      center.y += lift * Math.cos(pitch)
      const r = (zoom + pullback) * Math.cos(pitch)
      camera.position.set(
        center.x + r * sin,
        center.y + (zoom + pullback) * Math.sin(pitch),
        center.z + r * cos,
      )
      camera.position.y = Math.max(
        camera.position.y,
        elevation(camera.position.x, camera.position.z) + 0.9,
      )
      if (shake > 0.001) camera.position.x += Math.sin(now * 0.07) * shake
      camera.lookAt(center)
      if (actors.has(target)) ring.position.copy(actors.get(target).root.position).y += 0.09
    }
    ring.visible = !preview && !battle && !!actors.get(target)?.data.hp
    const selected = actors.get(target)?.data
    if (bearing && selected && !preview && !battle && !watchingHistory) {
      const p = player.root.position
      const angle = yaw - Math.atan2(p.x - selected.x, p.z - selected.z)
      const facing = heading(angle)
      const label = 'Look toward target · ' + facing
      if (bearing.getAttribute('aria-label') !== label) bearing.setAttribute('aria-label', label)
      bearing.style.setProperty('--angle', Math.round((angle * 180) / Math.PI) + 'deg')
    }
    charge.visible =
      !preview &&
      !!selected?.hp &&
      selected.forecast?.charged &&
      selected.inRange &&
      !!player.data.hp
    ward.visible = !preview && !!guarding && !!player.data.hp
    if (charge.visible) charge.position.copy(ring.position).y += 0.05
    if (ward.visible) ward.position.copy(player.shade.position).y = player.root.position.y + 0.13
    if (!reduced) {
      charge.rotation.z = -playbackTime * 0.56
      charge.material.opacity = 0.84 + Math.cos(playbackTime * 4) * 0.14
      ward.rotation.z = playbackTime * 0.32
    }
    const animating = acting && valid(acting.a) && acting.until > playbackTime
    const fighter = animating ? acting.a : actors.get(members[battle?.slot]?.id ?? hero)
    showBeat(animating && battle && !watchingHistory ? acting : null)
    ceremony.update(battle && fighter, reduced ? 0 : dt, battle && actors.get(target), camera)
    camera.updateMatrixWorld()
    // A traveler can walk straight through the orbit camera. Only drop the
    // obstructing rig and shadow until they clear the ray. Keep the minimap,
    // party, world positions and incoming events intact.
    const following = closeView()
    if (!preview && !battle && !watchingHistory && player.data.hp) {
      crown.copy(player.root.position)
      crown.y += 1.22
      crown.applyMatrix4(camera.matrixWorldInverse)
      const foe = actors.get(target)
      if (foe) {
        opponent.copy(foe.root.position)
        opponent.y += heightOf(foe) * 0.46
        opponent.applyMatrix4(camera.matrixWorldInverse)
      }
      for (const a of actors.values()) {
        if (a === player || !a.root.visible || !a.data.role) continue
        if (!following && a.data.partySlot != null) continue
        companion.copy(a.root.position)
        companion.y += 1.14
        companion.applyMatrix4(camera.matrixWorldInverse)
        if (blocksSightline(crown, companion) || (foe && blocksSightline(opponent, companion))) {
          a.root.visible = a.shade.visible = false
        }
      }
    }
    shake = damp(shake, 0, 12, dt)
    light.intensity = damp(light.intensity, 0, 10, dt)
    fx.update(
      dt,
      valid,
      (b, pos, color, amount, style) => {
        watchfire.contact(b)
        b.play('hit', style)
        sampleActor(b, 0)
        light.color.setHex(color)
        light.position.copy(pos)
        light.intensity = 14
        if (b === player || b.data.id === target) shake = 0.045
        showDamage(pos, amount, false)
        onImpact?.(b.data.id)
      },
      camera,
    )
    watchfire.update(dt, valid)
    for (const [tag, point] of impacts) placeDamage(tag, point)
    const placed = []
    land.beginView(player.root.position, actors.get(target)?.root.position)
    for (const a of [...actors.values()].sort(
      (a, b) => Number(b.data.id === target) - Number(a.data.id === target),
    )) {
      const height = heightOf(a) * a.root.scale.y
      if (
        !preview &&
        a.root.visible &&
        !a.dead &&
        (a === player || a.data.id === target || !a.data.kind)
      )
        land.reveal(camera, a.root.position, height)
      const [x, y, out] = project(a.root.position.clone().add(V(0, height, 0)))
      a.tag.hidden =
        x < 42 ||
        x > canvas.clientWidth - 42 ||
        preview ||
        a === player ||
        (battle && a.data.id === target) ||
        (closeView() && camera.aspect < 0.8 && a.data.kind && a.data.id !== target) ||
        (a.data.partySlot != null && (!battle || a !== fighter || animating)) ||
        a.dead ||
        out ||
        !a.root.visible ||
        y < (canvas.clientWidth <= 900 ? 178 : 108) ||
        y > canvas.clientHeight - bar - 28 ||
        (x > canvas.clientWidth * 0.81 && y < 260) ||
        (x < canvas.clientWidth * 0.27 && y < 148) ||
        placed.some(
          (p) =>
            Math.abs(x - p.x) < 124 && Math.abs(y - p.y) < (p.text === a.tag.textContent ? 70 : 28),
        )
      if (!a.tag.hidden) {
        placed.push({ x, y, text: a.tag.textContent })
        a.tag.style.transform =
          'translate(-50%,-100%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
        a.tag.classList.toggle('selected', a.data.id === target)
      }
    }
    signals.update(reduced ? 0 : dt, player.root.position)
    land.update(camera, reduced ? 0 : dt, preview, player.root.position, battle, shot ? 'face' : detail, terraceRise)
    // Keep the live world current under a cutaway. A new poll can
    // interrupt it and return to the road or enter combat immediately.
    if (take && !preview) court.draw(renderer, take, camera.aspect, reduced ? 0 : dt)
    else renderer.render(scene, camera)
    if (pendingPhoto && !turntable.moving) {
      const { ready, after } = pendingPhoto
      pendingPhoto = null
      try {
        if (gl.isContextLost()) ready(null)
        else canvas.toBlob(ready, 'image/png')
      } catch {
        ready(null)
      }
      for (const [amount, direct] of after) turnPreview(amount, direct)
    }
    if (finish && !replay.length && ![...actors.values()].some((a) => fx.pending(a) || a.dying)) {
      finishAfter ??= playbackTime + (reduced ? 0 : 0.6)
      if (!reduced && playbackTime < finishAfter) return
      const next = finish
      finish = null
      setWorld(next.s, next.id, [], next.notifyImpact)
    }
  }
  requestAnimationFrame(frame)
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY]
    start = [...drag]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!drag || battle) return
    dirty = true
    const dx = e.clientX - drag[0],
      dy = e.clientY - drag[1]
    if (preview) {
      if (dx) turnPreview(dx * 0.012, true)
    } else {
      desiredYaw = yaw -= dx * 0.008
      manualOrbit = true
      route = null
      orbit = pitch = clamp(pitch + dy * 0.006, 0.055, 1.22)
    }
    drag = [e.clientX, e.clientY]
  }
  canvas.onpointercancel = () => (drag = null)
  canvas.onpointerup = (e) => {
    drag = null
    if (preview || battle || !start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6)
      return
    const r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    for (const a of actors.values()) {
      if (!a.data.kind || a.dead) continue
      const [sx, sy, out] = project(a.root.position.clone().add(V(0, 1.25, 0)))
      if (!out && Math.hypot(x - sx, y - sy) < 45) return onPoint(a.data)
    }
    ray.setFromCamera(new T.Vector2((2 * x) / r.width - 1, 1 - (2 * y) / r.height), camera)
    const hit = ray.intersectObject(land.floor)[0]
    if (hit) onPoint(hit.point)
  }
  canvas.onwheel = (e) => {
    if (preview || battle || window.parent !== window) return
    e.preventDefault()
    dirty = true
    if (closeView()) magnification = clamp(magnification + e.deltaY * 0.002, 0.74, 1.85)
    else zoom = clamp(zoom + e.deltaY * 0.012, 5, 20)
  }
  return {
    setWorld,
    roster,
    resetScene,
    presentCut() {
      // The playhead can change the DOM just after a WebGL frame. Paint
      // its new pose in the same task, without advancing the hit clock.
      measure()
      draw(last)
    },
    replayLine(line, partner) {
      if (!watchingHistory) return
      court ??= townStage()
      court.open({ row: 4, lines: partner ? [line, { speaker: partner }] : [line] })
      // The party fights to screen right. Keep the same eyeline on the cut.
      dialogue = dialogueShot(line, partner, 1, !partner)
      invalidate()
    },
    dialogue(line, other, side, story, advance) {
      if (!preview && line) {
        if (!story || battle || watchingHistory) return false
        court ??= townStage()
        court.open(story)
      }
      if (!line?.sigil) apparition?.clear()
      if (!line) court?.clear()
      cancelPhoto()
      drag = start = null
      dialogue = line ? dialogueShot(line, other, side, Boolean(line.reading)) : undefined
      if (dialogue) dialogue.advance = advance
      invalidate()
      return true
    },
    inspect(mode) {
      if (!preview) return
      cancelPhoto()
      if (!detail || !mode) turntable.reset()
      detail = mode
      if (!mode) {
        camera.zoom = 1.8
        camera.updateProjectionMatrix()
      }
      invalidate()
    },
    capturePortrait() {
      if (!preview || !detail || dialogue || pendingPhoto) return null
      return new Promise((resolve) => {
        pendingPhoto = { ready: resolve, after: [] }
        invalidate()
      })
    },
    rotate(amount) {
      if (!detail) return
      turnPreview(amount)
    },
    followLeader(value) {
      follow = value
      magnification = 1
      invalidate()
    },
    faceTarget(foe) {
      if (preview || battle || watchingHistory) return
      route = null
      manualOrbit = true
      orbit = 0.15
      this.aim(foe)
    },
    freeze(value) {
      frozen = value
      invalidate()
    },
    get time() {
      return playbackTime
    },
    get yaw() {
      return yaw
    },
    followRally(hunt) {
      if (!manualOrbit && route?.id !== hunt.id) this.aim(hunt, true)
    },
    endRoute() {
      route = null
      invalidate()
    },
    aim(d, rally = false) {
      if (battle) return
      route = rally ? d : null
      // A watch update can contain both travel and combat. Frame from the
      // accepted arrival, even if the walking animation is still catching up.
      const player = actors.get(hero)
      const p =
        d?.kind && !rally && player?.destination ? player.destination : player?.root.position
      if (p && d) {
        dirty = true
        if (watchingHistory && d.kind && target && !actors.get(target)?.faced) cut = true
        const point = d.kind ? stageOpponent(p, d) : d
        desiredYaw = aimYaw(p, point, camera.aspect, rally)
        if (d.kind && !rally && closeView())
          desiredYaw = followYaw(p, point, camera.aspect, desiredYaw)
        actors.get(hero).root.rotation.y = Math.atan2(point.x - p.x, point.z - p.z)
      }
    },
    cue(action) {
      actors.get(hero)?.play(action)
    },
  }
}
