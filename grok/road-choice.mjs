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
      ? 25 * foe.level : null,
    needed: state.tactics.xpToLevel,
    kind: route.kind, direct: route.direct, alternative: route.alternative
  }
}

export function sameRoadChoice(reviewed, state, id) {
  return Boolean(reviewed && JSON.stringify(reviewed) === JSON.stringify(roadChoice(state,id)))
}
