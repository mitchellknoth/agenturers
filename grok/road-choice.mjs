import { encounterXp } from './regions.mjs'

// Compare only the facts behind the displayed choice. A foe's orbit may drift
// between reads even when the named contact and both offered steps still agree.
export function roadChoice(state, id) {
  const route = state?.tactics?.crossings?.[id]
  if (!route || !state.party || state.battle || !state.self.hp || !state.actions.includes('move')) return
  const hunt = state.hunts.find(h => h.id === id && h.hp)
  const foe = state.enemies.find(e => e.id === route.foe && e.hp)
  if (!hunt || !foe) return
  return {
    hero: state.self.id, rev: state.self.rev, hp: state.self.hp, xp: state.self.xp, kills: state.self.kills,
    party: state.party.map(p => [p.name,p.role,Boolean(p.controlled)]),
    hunt: hunt.name, foe: foe.name, foeId: foe.id, level: foe.level, foeHp: foe.hp,
    baseXp: !state.hunts.some(h => h.id === foe.id) && Number.isSafeInteger(foe.level) && foe.level > 0
      ? encounterXp(foe.level) : null,
    needed: state.tactics.xpToLevel,
    kind: route.kind, direct: route.direct, alternative: route.alternative
  }
}

export function sameRoadChoice(reviewed, state, id) {
  return Boolean(reviewed && JSON.stringify(reviewed) === JSON.stringify(roadChoice(state,id)))
}

// A crossing button can uncover another travel control at the same place.
// Compare input timestamps, including when rendering delayed delivery.
// On automatic dismissal, count from the earlier tap in the panel so an
// old tap cannot claim a fresh input on the road.
export function roadGestures() {
  let last, released
  const held = new Set()
  function transition(event, start = performance.now()) {
    if (event?.detail > 0) {
      last = { x: event.clientX, y: event.clientY, until: start + 450 }
    }
  }
  function repeated(event) {
    const { type, detail, pointerId, clientX, clientY } = event
    if (type === 'keydown') {
      last = undefined
      return false
    }
    if (type === 'pointerdown') {
      released = undefined
      held.delete(pointerId)
      if (!last || event.timeStamp >= last.until || Math.hypot(clientX - last.x, clientY - last.y) > 20) {
        last = undefined
        return false
      }
      held.add(pointerId)
      return true
    }
    if (type === 'click') {
      // Some browsers still deliver a MouseEvent for the compatibility click.
      if (!detail || released === undefined || (pointerId != null && released !== pointerId)) return false
      released = undefined
      return true
    }
    if (!held.delete(pointerId)) return false
    if (type === 'pointerup') released = pointerId
    return true
  }
  return { transition, repeated }
}
