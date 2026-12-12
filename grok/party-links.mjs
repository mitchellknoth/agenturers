import { heroId } from './orders.mjs'
import { pilots } from './pilots.mjs'
import { towns } from './settlements.mjs'

// A public watch shows which seats are occupied, never the existing controller IDs.
export function linkBasis({ self, party, town, battle }) {
  if (!heroId(self?.id) || !Number.isSafeInteger(self.rev) || self.rev < 0 ||
      !(self.hp > 0) || battle || !towns.some(t => t.name === town) ||
      !Array.isArray(party) || party.length < 3 || party.length > 4 ||
      party[0]?.name !== self.name || party[0]?.role !== self.role || party[0]?.controlled ||
      !party.every(m => pilots.some(p => p.name === m?.name && p.role === m.role) &&
        (m.controlled === undefined || typeof m.controlled === 'boolean')) ||
      new Set(party.map(m => m.name)).size !== party.length) return null
  const free = party.slice(1).filter(m => !m.controlled)
  if (!free.length) return null
  return {
    id: self.id, rev: self.rev, town,
    lineup: party.map(m => m.name + '/' + m.role).join(','),
    linked: party.filter(m => m.controlled).map(m => m.name).join(',') || 'none',
    free: free.map(({name, role}) => ({name, role})),
  }
}

export function publicLinks(basis, values, origin) {
  const prefix = origin + '/?watch='
  if (!basis || values.length !== basis.free.length) return null
  const ids = values.map(v => v.trim()).map(v => v.startsWith(prefix) ? v.slice(prefix.length) : '')
  if (!ids.every(heroId) || new Set([basis.id, ...ids]).size !== ids.length + 1) return null
  return ids
}

export function setupOrder(state, ids) {
  const b = linkBasis(state)
  if (!b || ids.length !== b.free.length || !ids.every(heroId) ||
      new Set([b.id, ...ids]).size !== ids.length + 1) return null
  const changes = b.free.map((m, i) => m.name + '=' + ids[i]).join(', ')
  const text = `Agenturers World only. Original captain token only. Pin expectedHero="${b.id}" always. No token in chat/URLs. No purchases. Stop on error, mismatch or missing save. Start rev=${b.rev}. Before each write inspect_world. Require matching self.id, rev=start+completed grants here, alive in ${b.town} outside battle, ordered party ${b.lineup}. Initially linked seats are ${b.linked}. Privately check tactics.controllers matches those seats then changes only by completed links. Never replace or clear. Wait tactics.cooldownMs. Use act_in_world action="assign" at that rev once per free member=controller pair in order ${changes}. Check success and rev+1 each. Inspect to verify all. Report linked aliases only and stop. No retries. No other actions.`
  return text.length <= 1000 ? text : null
}
