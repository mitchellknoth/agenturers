// Only the accepting server can distinguish a grant from captain cover.
// Treat pre-journal entries and contradictory evidence as unknown.
export function decisionBy({ via, action, member, turn, foe, response }) {
  if (!['move', 'engage', 'strike', 'mark', 'guard', 'rest', 'flee', 'attune'].includes(action))
    return
  const linked = member?.controlled === true
  if (linked && !(turn && (['strike', 'mark'].includes(action) ? foe :
    ['guard', 'rest'].includes(action) && response?.foe))) return
  if (via === 'companion_turn') return linked ? 'linked' : undefined
  if (via === 'act_in_world' || via === '/world/act') return linked ? 'cover' : 'captain'
}

export function byline(entry) {
  const who = decisionBy(entry)
  if (!who) return ''
  if (who === 'linked') return 'Linked guest · MCP'
  return (who === 'cover' ? 'Captain cover' : 'Captain') +
    (entry.via === '/world/act' ? ' · Direct' : ' · MCP')
}

// Compare the end of each decision with the next *starting* state or the
// captured snapshot. A kill by someone else can change XP at the same rev.
// Don't attach credit to either blow or guess what a missing entry did.
export function betweenTurns(after, next) {
  if (next.rev !== after.rev) return 'Break in the record'
  if (next.xp <= after.xp) return ''
  const level = next.level > after.level ? ' · Level ' + next.level : ''
  return 'Between turns · Captain +' + (next.xp - after.xp) + ' XP' + level
}
