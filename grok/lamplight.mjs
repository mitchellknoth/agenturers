import { heroId } from './orders.mjs'
import { pilots } from './pilots.mjs'
import { scoreLine } from './actors/diction.mjs'

// A lantern is a memory of a visit. It never places another player here.
const scripts = {
  empty: {
    title: 'The second wick',
    lines: [
      ['wonder', 'Why are there two?', 'uAi a de tU', { down: [1, 3] }],
      ['kind', 'One for the way home.', 'uAn fo da uE Om', { gesture: 3 }],
      ['wry', 'And the other?', 'And da Ada', { close: true, restraint: 0.3 }],
      [
        'kind',
        'For someone still out there.',
        'fo sAmuan stil Aut dE',
        { wait: 0.3, down: [-1, 3], change: 3, response: 'glow' },
      ],
    ],
    solo: [
      ['wonder', 'Two wicks. One match.', 'tU uIts uAn mAt', { down: [0, 3] }],
      ['kind', 'Someone else brings the second.', 'sAmuan Els mdins da sEand', { close: true, wait: 0.3 }],
    ],
  },
  waiting: {
    title: 'Through the sleet',
    lines: [
      ['wonder', 'It stayed lit.', 'it stEd lIt', { down: [-1, 1] }],
      ['concern', 'All night? Through that sleet?', 'Ol nAit fdU dat slIt', { close: true, jolt: 1 }],
      ['kind', 'Look. Someone cupped the glass.', 'lU sAmuan Amd da lAs', { gesture: 2 }],
      [
        'wonder',
        'I can see the fingerprints.',
        'ai an sI da fInamints',
        { down: [0, 5], to: 'kind', change: 4, response: 'quiet' },
      ],
    ],
    solo: [
      ['concern', 'All night in that sleet…', 'Ol nAit in dat slIt', { down: [-1, 4] }],
      ['wonder', 'And you stayed lit.', 'and iu stEd lIt', { wait: 0.22, to: 'kind', change: 2 }],
    ],
  },
  paired: {
    title: 'Someone came back',
    lines: [
      ['wonder', 'There were two shadows on the road.', 'dE uE tU sAdos an da dOd', { gesture: 2 }],
      ['alert', 'Who was with you?', 'u uos uId iU', { close: true }],
      ['wry', 'Nobody. Look behind you.', 'nOmdi lU miAind iu', { gesture: 2, to: 'grin', change: 2 }],
      [
        'wonder',
        'Oh… both lamps.',
        'O mOf lAms',
        { down: [-1, 1], wait: 0.36, to: 'grin', change: 1, jolt: 1, response: 'delight' },
      ],
    ],
    solo: [
      ['alert', 'Two shadows?', 'tU sAdos', { down: [-1, 1] }],
      ['wonder', 'Oh… both lamps.', 'O mOf lAms', { wait: 0.3, to: 'grin', change: 1 }],
    ],
  },
}

export function lampState(s) {
  const { state, generation } = s?.keepLight ?? {}
  if (typeof state !== 'string' || !Object.hasOwn(scripts, state) || typeof generation !== 'string') return
  if (
    state === 'empty'
      ? generation !== 'initial'
      : !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(generation)
  )
    return
  return state
}
const pilotSeat = (seat) => pilots.some((p) => p.name === seat?.name && p.role === seat.role)
const castSeat = (seat) => (pilotSeat(seat) ? seat.name : null)

function atStand(s) {
  return (
    lampState(s) &&
    s.self?.hp > 0 &&
    s.battle === null &&
    s.town === 'Cinderwatch' &&
    Array.isArray(s.party) &&
    s.party.length >= 1 &&
    s.party.length <= 4 &&
    s.party[0]?.name === s.self.name &&
    s.party[0]?.role === s.self.role &&
    typeof s.self.name === 'string' &&
    s.self.name.trim().length > 0 &&
    s.self.name.length <= 40 &&
    ['warden', 'ranger', 'seer'].includes(s.self.role) &&
    s.party.slice(1).every(pilotSeat) &&
    new Set(s.party.map((p) => p.name.toLowerCase())).size === s.party.length
  )
}

export function lampPlay(s) {
  if (!atStand(s)) return
  const { state, generation } = s.keepLight
  const { title, lines, solo } = scripts[state]
  // The captain can use the stand under a custom name. Only matching
  // roster members speak, never the captain's free-form display name.
  const names = s.party.map(castSeat)
  const cast = names.filter(Boolean).slice(0, 2)
  if (!cast.length) return
  const script = cast.length === 1 ? solo : lines
  return {
    title,
    row: 0,
    lanterns: { state, generation, names },
    lines: script.map((part, i) => scoreLine(cast[i % cast.length], ...part)),
  }
}
export function stillAtLamps(s, play) {
  const { state, generation, names } = play.lanterns
  return Boolean(
    atStand(s) &&
      s.keepLight.state === state &&
      s.keepLight.generation === generation &&
      s.party.length === names.length &&
      s.party.every((p, i) => castSeat(p) === names[i]),
  )
}

// Watchers see the yard and a trophy, never the captain's history or offer.
// A draft can only ask the original chat to check both before deciding.
export function lampBasis(s, watching) {
  if (!atStand(s) || !heroId(s.self.id) || !Number.isSafeInteger(s.self.rev) || s.self.rev < 0) return
  const { state, generation } = s.keepLight
  const earned = s.hunts?.some((h) => h.id === 'e-39' && h.earned === true) ?? false
  const privateView = watching ? null : s.tactics?.keepLight
  const result = privateView?.result ?? null
  if (result !== null && !['waiting', 'received', 'answered'].includes(result)) return
  const choice = state === 'waiting' ? 'answer' : 'leave'
  const offer =
    earned &&
    result === null &&
    (watching ||
      (privateView?.result === null &&
        privateView.offer?.choice === choice &&
        privateView.offer.generation === generation &&
        s.actions?.includes('keep_light') &&
        s.tactics.legalActions?.includes('keep_light')))
      ? { choice, generation }
      : null
  return { hero: s.self.id, rev: s.self.rev, state, generation, earned, result, offer }
}

export function lampDraft(s) {
  const basis = lampBasis(s, true)
  if (!basis?.offer) return
  const { hero, rev, offer } = basis
  return `Agenturers World only. Use the original captain’s private save. No new hero, purchases or other tools. Keep tokens out of chat and URLs. Pin expectedHero="${hero}". inspect_world. Stop on error, mismatch, active expedition or uncertainty. Require same self.id, rev=${rev}, Cinderwatch, alive, no battle, legal keep_light and tactics.keepLight.offer exactly ${JSON.stringify(offer)}. Decide whether to ${offer.choice} a light. If willing, ask me to confirm this choice and that ALL chats have stopped. Wait for my reply. Inspect again and require the same conditions. With confirmation only, act_in_world once, action="keep_light", light=that exact offer, same expectedHero and rev. No other actions or retry. Inspect and report the result.`
}
