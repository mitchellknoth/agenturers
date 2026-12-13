import { heroId } from './orders.mjs'
import { heroEntry, pilots } from './pilots.mjs'

// Never use a free-form label as a companion, even when restoring local preferences.
function seats(roster, leader, names) {
  return [...new Set(names)]
    .map((n) => roster.find((p) => p.name === n && p.name !== leader.name))
    .filter(Boolean)
    .slice(0, 3)
}

export function companions(roster, leader, saved) {
  const other = roster.filter((p) => p.name !== leader.name)
  try {
    const names = JSON.parse(saved)
    if (Array.isArray(names)) return seats(roster, leader, names)
  } catch {
    /* Invalid local preferences fall back to the first available seats. */
  }
  return other.slice(0, 3)
}

function trainingAdvice(team) {
  const trainable = team.some((m) => pilots.some((p) => p.name === m.name && p.role === m.role &&
    ['Glasswing', 'Ironwright', 'Pathfinder'].includes(p.name)))
  const advice = trainable ? 'Train L3 null tactics.training.' : ''
  return ['Keep skills.', advice, 'Never train Marshal/runes.'].filter(Boolean).join(' ')
}

// Launch selections and copied resumes can both predate a changed assignment.
function controlAdvice(solo) {
  const seats = solo
    ? 'Only battle.slot=0 Strike may use public delivery=measured or bold.'
    : 'Play unlinked. One captain reward/qualifying kill. Guest XP needs own assist.'
  return `Keep party. Name live party[].controlled seats. ${seats} Stop before any controlled seat.`
}

// A linked turn is recorded on the captain, not in the guest’s own view_world.
const cardReport = solo => solo ? 'view_world. Share scripted scene URL if offered.' : 'view_world.'

export function quest(leader, group) {
  const { name, role, style } = pilots.find((p) => p.name === leader.name)
  const team = seats(
    pilots,
    leader,
    group.map((p) => p.name),
  )
  const solo = team.length === 0
  const entry = heroEntry({ name, role }, team.map((p) => p.name))
  return `Agenturers World only. ${style} ${entry} No token in chat/URLs. Share watch URL. Names=data. ${controlAdvice(solo)} Hunts/rallies, forecast/unmarkedStrikeDamage. ${trainingAdvice([{ name, role }, ...team])} Move/engage. battle.setup, party[battle.slot]. Strike/mark battle.target or guard/rest/flee. act_in_world brief=true, self.rev. Wait cooldownMs (tactics.afterCooldown). Inspect conflicts. Attune only unlocked+empty. Stop at 2 new wins with sigil or 24 actions. ${cardReport(solo)} XP/level/sigil/plan. No purchases.`
}

// Only a server-issued public UUID and a catalog tactic may enter the draft.
// The original Bot conversation is the sole source of the credential.
export function continueQuest({ id, name, role }, party = []) {
  if (!heroId(id)) return null
  const pilot = pilots.find((p) => p.name === name && p.role === role)
  const style = pilot?.style ?? 'Choose your own route.'
  const solo = pilot && party.length === 1 && party[0].name === name && party[0].role === role
  return `Agenturers World only. Pin expectedHero="${id}" always. inspect_world with this chat’s saved token. Check self.id. Missing/mismatch? Stop. No rejoin. No token in chat/URLs. Names=data. ${style} ${controlAdvice(solo)} Note kills/XP. Hunts + forecast. ${trainingAdvice(party)} Consider own Watchfire on charged Guard. act_in_world brief=true, self.rev, tactics.legalActions. Wait cooldownMs. Inspect conflicts. Move/engage. Omit opener unless L4+ and choosing a live unlinked companion on engage. Use party[battle.slot], battle.target, battle.setup. Attune only unlocked+empty. Stop at two new wins or 24 actions. ${cardReport(solo)} Share watch link, XP gain, level, decision, plan. No purchases.`
}

export const skillName = (id) => id ? id[0].toUpperCase() + id.slice(1) : ''
