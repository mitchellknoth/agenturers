import { decisionBy } from './decisions.mjs'
import { pilots } from './pilots.mjs'
import { encounterName } from './regions.mjs'

export function defeated(entry) {
  return entry.foe?.hp > 0 && entry.damage === entry.foe.hp
}

export const sigils = ['ember', 'stone', 'bloom']

function recordedProgress(state) {
  return state && Number.isSafeInteger(state.rev) && state.rev >= 0 &&
    Number.isSafeInteger(state.xp) && state.xp >= 0 && state.level === 1 + Math.floor(state.xp / 50) &&
    Number.isSafeInteger(state.kills) && state.kills >= 0 && state.sigil === null
}

// A finishing guest cannot choose the captain's sigil. Only a separate,
// consecutive attunement on the same recorded state can end this chapter.
// The current hero supplies identity alone. Their equipment can change.
export function firstChoice(finish, choice, captain) {
  if (choice?.action !== 'attune' || !captain || !finish ||
      !pilots.some(p => p.name === captain.name && p.role === captain.role)) return
  if (decisionBy(choice) !== 'captain' ||
      ['member', 'turn', 'delivery', 'signal', 'foe', 'response'].some(key => key in choice)) return
  if (!decisionBy(finish) || !['strike', 'mark'].includes(finish.action) || !defeated(finish)) return

  const { before: start, after: won } = finish
  if (!recordedProgress(start) || !recordedProgress(won) || won.rev !== start.rev + 1 ||
      won.kills !== start.kills + 1 || won.xp <= start.xp || won.level < 2 ||
      !Number.isSafeInteger(won.hp) || won.hp < 1 || !Number.isFinite(won.x) ||
      !Number.isFinite(won.z) || typeof won.guarding !== 'boolean') return

  const { before, after } = choice
  if (!before || before.sigil !== null || !sigils.includes(after?.sigil) ||
      before.rev !== won.rev || !Number.isSafeInteger(after.rev) || after.rev !== won.rev + 1) return
  for (const key of ['hp', 'xp', 'level', 'x', 'z', 'kills', 'guarding']) {
    if (won[key] !== before[key] || before[key] !== after[key]) return
  }
  return after.sigil
}

// A full party rotation makes a short scene. Longer fights form chapters.
// Cuts never bridge a missing command, a rival's finish or a new encounter.
export function battleScenes(replay, captain) {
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
    const choice = firstChoice(entry, replay[i + 1], captain)
    if (choice) {
      scene.attune = i + 1
      scene.title += ' · ' + choice[0].toUpperCase() + choice.slice(1)
    }
    prev = defeated(entry) || !after.hp ? null : { id: foe.id, turn, rev: after.rev }
  }
  return scenes
}

// The optional suffix pins one specific post-battle choice. A link copied
// before attunement always ends on the original victory reaction.
export function sceneRange(hash) {
  const match = /^#scene=([1-9]\d{0,15})-([1-9]\d{0,15})(?:~([1-9]\d{0,15}))?$/.exec(hash)
  if (!match) return
  const first = Number(match[1]), last = Number(match[2])
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last < first || last - first >= 4) return
  if (!match[3]) return { first, last }
  const attune = Number(match[3])
  if (Number.isSafeInteger(attune) && attune === last + 1) return { first, last, attune }
}

export function sceneFragment(replay, part = battleScenes(replay).at(-1)) {
  if (!part) return
  let hash = '#scene=' + replay[part.from].after.rev + '-' + replay[part.to].after.rev
  if (part.attune !== undefined) hash += '~' + replay[part.attune]?.after?.rev
  if (sceneRange(hash)) return hash
}

export function latestScene(replay, captain) {
  const part = battleScenes(replay, captain).at(-1)
  return part && sceneFragment(replay, part)
}

export function findScene(replay, range, captain) {
  if (!range || !Array.isArray(replay)) return
  const from = replay.findIndex(entry => entry?.after?.rev === range.first)
  const to = from + range.last - range.first
  if (from < 0 || replay[to]?.after?.rev !== range.last) return
  // Rebuild the exact slice. The next turn, or an older turn expiring,
  // can change how the journal divides a longer fight into chapters.
  const includesChoice = range.attune !== undefined
  if (includesChoice && replay[to + 1]?.after?.rev !== range.attune) return
  const [part] = battleScenes(replay.slice(from, to + (includesChoice ? 2 : 1)), captain)
  if (part?.from !== 0 || part.to !== to - from) return
  if (!includesChoice) return { ...part, from, to }
  if (part.attune === part.to + 1) return { ...part, from, to, attune: to + 1 }
}
