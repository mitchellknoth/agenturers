import { decisionBy } from './decisions.mjs'
import { deliveryFor, pilotLine, styles } from './pilot-lines.mjs'
import { actionNames, partyLine } from './party-lines.mjs'
import { defeated } from './battle-index.mjs'
export { battleScenes } from './battle-index.mjs'
import { scoreLine } from './actors/diction.mjs'

// The journal is the record. These are scripted performances, never
// transcripts. Only a matching pilot and an actual party turn get a line.
const openings = {
  Marshal: ['alert', 'Hold steady. On my word!', 'Old stEdi on mai uEd', { gesture: 4 }],
  Ironwright: ['wry', 'Let’s see where it bends.', 'lEts si ue it mEnds', { down: [1, 3] }],
  Pathfinder: ['grin', 'I know a shortcut!', 'ai nO a sOtat', { jolt: 3 }],
  Runekeeper: ['alert', 'Now. Before the ink dries.', 'nAu mifO da in dAis', { to: 'wry', change: 3 }],
  Glasswing: ['wonder', 'Oh… I see the seam.', 'O ai sI da sIm', { to: 'alert', change: 2 }],
  Watchtower: ['concern', 'Careful. It’s turning!', 'Efal its tEni', { to: 'alert', change: 1 }],
  Aegis: ['alert', 'Stand clear of me.', 'stAnd liA af mi'],
  Thorn: ['wry', 'Missed a spot.', 'mIst a smAt', { to: 'grin', change: 2 }],
  Astrolabe: ['wonder', 'Three beats. Then here!', 'fdI mits den iA', { to: 'alert', change: 2 }],
  Oathkeeper: ['alert', 'This far. No further.', 'dis fA nO feda'],
  Goldveil: ['wry', 'Make it count.', 'mE it Aund', { down: [-1, 1] }],
  Augur: ['concern', 'I know this moment.', 'ai nO dis mOment', { to: 'kind', change: 2 }],
  Herald: ['grin', 'Wake the valley!', 'uE da fAli', { jolt: 0 }],
}
// Inspect plays the exact same scores as a recorded turn, without a
// recording or a request to the world. Keep the timing and camera in sync.
function opening(name, delivery) {
  return delivery ? pilotLine(name, delivery) : openings[name]
}
const strikes = ['standard', 'measured', 'bold']
export const readings = [...strikes, ...actionNames]

export function readingGroup(index) {
  return index < strikes.length ? 'Strike · ' : 'Action · '
}

export function strikeReadings(name) {
  if (!Object.hasOwn(openings, name)) return []
  return strikes.map(mode => {
    const delivery = mode === 'standard' ? undefined : mode
    const [mood, text, sounds, direction] = opening(name, delivery)
    return { ...scoreLine(name, mood, text, sounds, { close: true, ...direction }), reading: styles[delivery] ?? 'Standard' }
  })
}

export function battleReadings(name) {
  const takes = strikeReadings(name)
  if (!takes.length) return []
  for (const action of actionNames) {
    const [mood, text, sounds, direction] = partyLine(name, action)
    const reading = action[0].toUpperCase() + action.slice(1)
    takes.push({ ...scoreLine(name, mood, text, sounds, { close: true, ...direction }), reading })
  }
  return takes
}

const lastBreath = ['wonder', 'Oh… still standing.', 'O stil stAndi',
  { down: [0, 2], to: 'grin', change: 2, jolt: 2, response: 'delight', hold: 0.53 }]
const relief = ['concern', 'It’s quiet again.', 'its uAiAt aEn',
  { down: [-1, 1], to: 'kind', change: 2, wait: 0.26, response: 'glow', restraint: 0.23 }]

// Only the finishing entry can describe this gain. A later watch poll can
// include credit from another fight even at the same captain revision.
function captainGain({ before, after }) {
  if (![before.xp, after.xp].every(Number.isSafeInteger) || before.xp < 0 || after.xp <= before.xp) return ''
  const level = [before.level, after.level].every(Number.isSafeInteger) &&
    before.level > 0 && after.level > before.level ? ' · Level ' + after.level : ''
  return 'Captain +' + (after.xp - before.xp) + ' XP' + level
}

const controllers = { captain: 'Captain', cover: 'Captain cover', linked: 'Linked guest' }
const moves = { strike: 'Strike', mark: 'Mark', guard: 'Guard', rest: 'Rest' }

export function storyboard({ from, to }, replay, shots, captain) {
  const reel = []
  const voiced = new Set()
  const seen = new Map()
  for (let index = from; index <= to; index++) {
    const entry = replay[index]
    const { action, member: { name } } = entry
    const shot = shots[index]
    const delivery = deliveryFor(entry, captain)
    const move = delivery ? styles[delivery] + ' Strike' : moves[action]
    const context = [controllers[decisionBy(entry)], move].filter(Boolean).join(' · ')
    function speak([mood, text, sounds, direction], start, partner, reaction = false) {
      const line = scoreLine(name, mood, text, sounds, { close: !partner, ...direction })
      if (partner) line.trailListener = partner
      const gain = reaction ? captainGain(entry) : ''
      const summary = ['Scripted dialogue', name, context, gain, text].filter(Boolean).join(' · ')
      reel.push({ line, partner, index, start, end: start, duration: line.duration + 0.26,
        summary, context, gain, delivery: reaction ? undefined : delivery })
    }
    // A solo pilot need not call the same attack on every turn.
    const key = name + '/' + action
    const n = seen.get(action) ?? 0
    // Keep the existing limit of two different callers per support move.
    // Each explicit Strike choice gets a performance, even on repeated turns.
    if (delivery || (!voiced.has(key) && (action === 'strike' || n < 2))) {
      // A defensive action's opening frame already includes its effect.
      // Speak from the preceding pose while retaining the acting pilot.
      const { hp, guarding } = entry.before
      const ready = entry.response ? {
        ...shot.start,
        self: { ...shot.start.self, hp, guarding },
        tactics: { ...shot.start.tactics, guarding },
      } : shot.start
      const script = action === 'strike' ? opening(name, delivery) : partyLine(name, action)
      speak(script, ready)
      voiced.add(key)
      seen.set(action, n + 1)
    }
    reel.push({ ...shot, index })
    if (defeated(entry) && entry.after.hp) {
      const other = replay.slice(from, index).find(e => e.member.name !== name)
      speak(entry.after.level > entry.before.level ? lastBreath : relief, shot.end, other?.member.name, true)
    }
  }
  return reel
}
