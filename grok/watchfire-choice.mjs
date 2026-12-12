import { heroId } from './orders.mjs'
import { pilots } from './pilots.mjs'
import { townAt } from './settlements.mjs'

const integer = (value) => Number.isSafeInteger(value) && value >= 0
const kind = (value) => value === 'flare' || value === 'shelter'

function owner({ self, party }) {
  if (
    !heroId(self?.id) ||
    !integer(self.rev) ||
    !integer(self.level) ||
    self.level < 3 ||
    !integer(self.hp) ||
    !self.hp ||
    !party?.length ||
    party[0].controlled ||
    party[0].name !== self.name ||
    party[0].role !== self.role
  )
    return
  return pilots.find((p) => p.name === self.name && p.role === self.role)
}

export function watchfireTown(s) {
  return Boolean(
    s &&
    !s.battle &&
    s.town &&
    owner(s) &&
    s.town === townAt(s.self)?.name &&
    s.actions?.includes('train'),
  )
}

// Public state can offer a draft without implying that the captain knows a
// lesson. Never quote a binding, private training state or free-form names.
function opportunity(s) {
  if (s?.battle?.slot !== 0 || !owner(s) || !s.actions?.includes('guard')) return
  const foe = s.enemies?.find((e) => e.id === s.battle.target)
  const f = foe?.forecast,
    q = f?.guardBasis
  if (
    !q ||
    !f.charged ||
    s.tactics?.guarding ||
    q.captain !== s.self.id ||
    q.rev !== s.self.rev ||
    q.target !== foe.id ||
    !/^e-\d{1,2}$/.test(q.target) ||
    q.hp !== foe.hp ||
    !integer(q.hp) ||
    q.hp < 1 ||
    q.cost !== f.guardedDamage ||
    !integer(q.cost) ||
    q.cost < 1 ||
    q.cost >= s.self.hp ||
    typeof q.binding !== 'string' ||
    !/^[0-9a-f]{64}$/.test(q.binding)
  )
    return
  const { captain, rev, target, hp, cost, binding } = q
  return { captain, rev, target, hp, cost, binding }
}

export function watchfireOrder(s) {
  const learn = watchfireTown(s)
  if (!learn && !opportunity(s)) return null
  const p = owner(s)
  const task = learn
    ? 'Check town and tactics.watchfire.canTrain. Keep any lesson. Choose only if untrained. Flare marks a guardian for everyone for 8s on charged Guard. Shelter protects the next seat with Cover on Strike or Mark. To learn, use act_in_world once with action=train, watchfire=flare or shelter and original rev. Omit member and skill.'
    : 'Check your captain seat, learned tactics.watchfire and the charged guardian forecast.guardBasis. Weigh a finish against the Guard cost, spent setup and your public signal. Flare marks for 8s. Shelter prepares Cover. Only to signal, use act_in_world once with action=guard, original rev and signal combining your kind and learnedRev with that complete basis. Omit target and guardCall. Otherwise stop.'
  return `Agenturers World only. Use this original chat’s saved token and ID or stop. No token in chat/URLs. No purchases. Pin expectedHero="${s.self.id}" on every call. inspect_world. Verify ID, ${p.name}/${p.role}, rev=${s.self.rev}. Stop on mismatch, error, cooldown or uncertainty about an active run. Never interrupt an expedition. ${p.style} ${task} Reinspect to verify. Report your decision and stop. No other actions.`
}

// Freeze the exact facts shown to the player. Do not invalidate the choice
// as the enemy idles or the cooldown runs down. A new exchange at the same
// revision, even one costing the same HP, has a different opaque binding.
export function watchfireChoice(s) {
  const lesson = s?.tactics?.watchfire
  if (!lesson) return null
  const { kind: learned, learnedRev } = lesson
  const known = kind(learned) && integer(learnedRev) && learnedRev <= s.self.rev
  if (!known && !(learned === null && learnedRev === null)) return null
  const { id, rev, name, hp } = s.self
  if (watchfireTown(s) && lesson.canTrain === true)
    return { id, rev, name, learned, learnedRev, town: s.town }
  const quote = known && opportunity(s)
  if (!quote) return null
  return {
    id,
    rev,
    name,
    learned,
    learnedRev,
    hp,
    next: s.party[1]?.name ?? name,
    setup: s.battle.setup ?? null,
    signal: { ...quote, kind: learned, learnedRev },
  }
}
export function watchfireMove(choice, selected) {
  if (choice?.town && kind(selected) && choice.learned !== selected)
    return { action: 'train', rev: choice.rev, watchfire: selected }
  if (choice?.signal && choice.learned === selected)
    return { action: 'guard', rev: choice.rev, signal: choice.signal }
  return null
}
