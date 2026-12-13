import { byline, decisionBy } from './decisions.mjs'
import { deliveryFor, pilotLine, styles } from './pilot-lines.mjs'
import { actionNames, partyLine } from './party-lines.mjs'
import { lessonFor, lessonLine, lessons } from './watchfire-lines.mjs'
import { skillName } from './party.mjs'
import { firstSigilLine } from './sigil-lines.mjs'
import { defeated, firstChoice, sigils } from './battle-index.mjs'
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
export const readings = [...strikes, ...actionNames, ...lessons, ...sigils]

export function readingGroup(index) {
  if (index < strikes.length) return 'Strike · '
  if (index < strikes.length + actionNames.length) return 'Action · '
  return index < readings.length - sigils.length ? 'Lesson · ' : 'Sigil · '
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
  function add(key, [mood, text, sounds, direction]) {
    takes.push({ ...scoreLine(name, mood, text, sounds, { close: true, ...direction }), reading: skillName(key) })
  }
  for (const action of actionNames) add(action, partyLine(name, action))
  for (const signal of lessons) add(signal, lessonLine(name, signal))
  for (const sigil of sigils) takes.push({ ...firstSigilLine(name, sigil), reading: skillName(sigil) })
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

export function storyboard({ from, to, attune }, replay, shots, captain) {
  const reel = []
  const voiced = new Set()
  const seen = new Map()
  for (let index = from; index <= to; index++) {
    const entry = replay[index]
    const { action, member: { name } } = entry
    const shot = shots[index]
    const delivery = deliveryFor(entry, captain)
    const signal = lessonFor(entry, captain)
    const move = signal ? skillName(signal) : delivery ? styles[delivery] + ' Strike' : moves[action]
    const context = [controllers[decisionBy(entry)], move].filter(Boolean).join(' · ')
    function speak([mood, text, sounds, direction], start, partner, reaction = false) {
      const line = scoreLine(name, mood, text, sounds, { close: !partner, ...direction })
      if (partner) line.trailListener = partner
      const gain = reaction ? captainGain(entry) : ''
      const lesson = signal ? 'Level 3 lesson' : ''
      const summary = ['Scripted dialogue', name, context, lesson, gain, text].filter(Boolean).join(' · ')
      reel.push({ line, partner, index, start, end: start, duration: line.duration + 0.26,
        summary, context, lesson, gain, delivery: reaction ? undefined : delivery })
    }
    // A solo pilot need not call the same attack on every turn.
    const key = name + '/' + action
    const n = seen.get(action) ?? 0
    // Keep the existing limit of two different callers per support move.
    // Explicit Strike choices and demonstrated lessons always get their own beat.
    if (delivery || signal || (!voiced.has(key) && (action === 'strike' || n < 2))) {
      // A defensive action's opening frame already includes its effect.
      // Speak from the preceding pose while retaining the acting pilot.
      const { hp, guarding } = entry.before
      const ready = entry.response ? {
        ...shot.start,
        self: { ...shot.start.self, hp, guarding },
        tactics: { ...shot.start.tactics, guarding },
      } : shot.start
      if (signal) {
        // Include a silent listener only if this scene actually showed the
        // captain. The current party may have changed since the recording.
        const partner = signal === 'shelter' && captain.name !== name &&
          replay.slice(from, index).some(e => e.member.name === captain.name &&
            e.member.role === captain.role && decisionBy(e) === 'captain')
        speak(lessonLine(name, signal, partner), ready, partner ? captain.name : undefined)
      } else {
        speak(action === 'strike' ? opening(name, delivery) : partyLine(name, action), ready)
      }
      voiced.add(key)
      seen.set(action, n + 1)
    }
    reel.push({ ...shot, index })
    // The last turn stays with the fighter. Only a pinned, adjacent
    // choice moves the final reaction to the captain at their new level.
    const sigil = index === to && attune === to + 1 && firstChoice(entry, replay[attune], captain)
    if (sigil) {
      const line = firstSigilLine(captain.name, sigil)
      const choice = replay[attune]
      const context = byline(choice) + ' · ' + skillName(sigil)
      const gain = 'Level ' + choice.after.level + ' · ' + choice.after.xp + ' XP'
      const start = shots[attune].end
      const summary = ['Scripted dialogue', line.speaker, context, gain, line.text].join(' · ')
      reel.push({ line, index: attune, start, end: start, duration: line.duration + 0.26, summary, context, gain })
    } else if (defeated(entry) && entry.after.hp) {
      const other = replay.slice(from, index).find(e => e.member.name !== name)
      speak(entry.after.level > entry.before.level ? lastBreath : relief, shot.end, other?.member.name, true)
    }
  }
  return reel
}
