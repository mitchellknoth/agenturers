import { deliveryFor, pilotLine, styles } from './pilot-lines.mjs'
import { pilots } from './pilots.mjs'
import { encounterName } from './regions.mjs'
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
export function strikeReadings(name) {
  if (!Object.hasOwn(openings, name)) return []
  return [undefined, 'measured', 'bold'].map(delivery => {
    const [mood, text, sounds, direction] = opening(name, delivery)
    return { ...scoreLine(name, mood, text, sounds, { close: true, ...direction }), reading: styles[delivery] ?? 'Standard' }
  })
}

const calls = {
  mark: [
    ['wonder', 'There! See the glint?', 'dE si da lInt', { to: 'wry', change: 1, jolt: 0 }],
    ['alert', 'Watch the light.', 'uAt da lAit'],
  ],
  guard: [
    ['concern', 'Easy. I’ve got this.', 'Isi aif At dis', { to: 'kind', change: 1, down: [-1, 1] }],
    ['alert', 'Let it come.', 'lEt it Am'],
  ],
  rest: [
    ['concern', 'Just… one breath.', 'dast uAn mdEf', { down: [-1, 2], restraint: 0.16 }],
    ['concern', 'Steady. Breathe.', 'stEdi mdIf', { down: [-1, 1], to: 'kind', change: 1 }],
  ],
}
const lastBreath = ['wonder', 'Oh… still standing.', 'O stil stAndi',
  { down: [0, 2], to: 'grin', change: 2, jolt: 2, response: 'delight', hold: 0.53 }]
const relief = ['concern', 'It’s quiet again.', 'its uAiAt aEn',
  { down: [-1, 1], to: 'kind', change: 2, wait: 0.26, response: 'glow', restraint: 0.23 }]

function defeated(entry) {
  return entry.foe?.hp > 0 && entry.damage === entry.foe.hp
}

// A full party rotation makes a short scene. Longer fights form chapters.
// Cuts never bridge a missing command, a rival's finish or a new encounter.
export function battleScenes(replay) {
  const scenes = []
  let prev, scene
  for (const [i, entry] of replay.entries()) {
    const { member, turn, action, before, after } = entry
    const foe = ['strike', 'mark'].includes(action) ? entry.foe :
      ['guard', 'rest'].includes(action) ? entry.response?.foe : null
    if (!foe || !Number.isInteger(turn) || turn < 1 ||
        !pilots.some(p => p.name === member?.name && p.role === member.role) ||
        typeof foe.id !== 'string' || encounterName(foe.id) === foe.id ||
        !before?.hp || after?.rev !== before.rev + 1) {
      prev = null
      continue
    }
    if (!prev || prev.id !== foe.id || prev.turn + 1 !== turn ||
        prev.rev !== before.rev || i - scene.from >= 4) {
      scene = { from: i }
      scenes.push(scene)
    }
    scene.to = i
    scene.title = replay[scene.from].turn + (scene.from === i ? '' : '–' + turn) + ' · ' + encounterName(foe.id)
    prev = defeated(entry) || !after.hp ? null : { id: foe.id, turn, rev: after.rev }
  }
  return scenes
}

export function storyboard({ from, to }, replay, shots, captain) {
  const reel = []
  const voiced = new Set()
  const seen = new Map()
  for (let index = from; index <= to; index++) {
    const entry = replay[index]
    const { action, member: { name } } = entry
    const shot = shots[index]
    function speak([mood, text, sounds, direction], start, partner, delivery) {
      const line = scoreLine(name, mood, text, sounds, { close: !partner, ...direction })
      if (partner) line.trailListener = partner
      const summary = name + (delivery ? ' · ' + styles[delivery] : '') + ' · ' + text
      reel.push({ line, partner, index, start, end: start, duration: line.duration + 0.26, summary, delivery })
    }
    // A solo pilot need not call the same attack on every turn.
    const key = name + '/' + action
    const n = seen.get(action) ?? 0
    const delivery = deliveryFor(entry, captain)
    // Each explicit choice gets its own performance, even on repeated turns.
    if (delivery || (!voiced.has(key) && (action === 'strike' || n < calls[action].length))) {
      // A defensive action's opening frame already includes its effect.
      // Speak from the preceding pose while retaining the acting pilot.
      const { hp, guarding } = entry.before
      const ready = entry.response ? {
        ...shot.start,
        self: { ...shot.start.self, hp, guarding },
        tactics: { ...shot.start.tactics, guarding },
      } : shot.start
      const script = action === 'strike' ? opening(name, delivery) : calls[action][n]
      speak(script, ready, undefined, delivery)
      voiced.add(key)
      seen.set(action, n + 1)
    }
    reel.push({ ...shot, index })
    if (defeated(entry) && entry.after.hp) {
      const other = replay.slice(from, index).find(e => e.member.name !== name)
      speak(entry.after.level > entry.before.level ? lastBreath : relief, shot.end, other?.member.name)
    }
  }
  return reel
}
