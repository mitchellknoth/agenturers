import { pilots } from './pilots.mjs'
import { encounterName } from './regions.mjs'

export function defeated(entry) {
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

// A watch URL identifies a public hero. Only the two committed revision
// numbers travel in its fragment. Offsets in the 24-entry window can move.
export function sceneRange(hash) {
  const match = /^#scene=([1-9]\d{0,15})-([1-9]\d{0,15})$/.exec(hash)
  if (!match) return
  const first = Number(match[1]), last = Number(match[2])
  if (Number.isSafeInteger(first) && Number.isSafeInteger(last) && last >= first && last - first < 4)
    return { first, last }
}

export function sceneFragment(replay, part = battleScenes(replay).at(-1)) {
  if (!part) return
  const hash = '#scene=' + replay[part.from].after.rev + '-' + replay[part.to].after.rev
  if (sceneRange(hash)) return hash
}

export function findScene(replay, range) {
  if (!range || !Array.isArray(replay)) return
  const from = replay.findIndex(entry => entry.after.rev === range.first)
  const to = from + range.last - range.first
  if (from < 0 || replay[to]?.after.rev !== range.last) return
  // Rebuild the exact slice. The next turn, or an older turn expiring,
  // can change how the journal divides a longer fight into chapters.
  const [part] = battleScenes(replay.slice(from, to + 1))
  if (part?.from === 0 && part.to === to - from) return { ...part, from, to }
}
