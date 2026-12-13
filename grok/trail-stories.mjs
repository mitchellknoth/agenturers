import { pilots } from './pilots.mjs'
import { scoreLine } from './actors/diction.mjs'
import { stillAtLamps } from './lamplight.mjs'
import { townStory } from './town-stories.mjs'

// The road is a short interlude. A conversation never assigns a blow to a
// particular pilot, since a win can also arrive while another party fights.
const lights = {
  title: 'Blink Twice',
  lines: [
    [
      'wonder',
      'One little light. There in the reeds.',
      'uAn lItl lAit de in da dIds',
      { down: [1, 6], gesture: 4 },
    ],
    [
      'alert',
      'Two flashes. Then it waits.',
      'tU flAsis den it uEts',
      { down: [0, 2], close: true, gesture: 0, restraint: 0.42 },
    ],
    ['wonder', 'What’s it waiting for?', 'uAts it uEtin fo', { gesture: 2, restraint: 0.52 }],
    [
      'kind',
      'Look across the water. She blinked back.',
      'lU adOs da uAta si mlInt mA',
      { to: 'grin', change: 4, gesture: 1, hold: 0.74, response: 'glow' },
    ],
  ],
  solo: [
    [
      'wonder',
      'Two little flashes. Then you wait.',
      'tU lItl flAsis den iu uEt',
      { down: [0, 6], gesture: 1 },
    ],
    [
      'kind',
      'Oh… she blinked back.',
      'O si mlInt mA',
      { wait: 0.4, to: 'grin', change: 1, gesture: 2 },
    ],
  ],
}
const cheer = {
  title: 'The Far Bank',
  lines: [
    ['wry', 'Go on. Say it.', 'O An sE it', { gesture: 2, restraint: 0.65 }],
    ['wonder', 'We won.', 'ui uAn', { wait: 0.46, down: [-1, 1], close: true, restraint: 0.18 }],
    [
      'wry',
      'I think the far bank missed that.',
      'ai fIn da fA mAn mIst dat',
      { gesture: 3, to: 'grin', change: 5 },
    ],
    [
      'wonder',
      'We won!',
      'uI uAn',
      { to: 'grin', change: 0, jolt: 1, gesture: 1, hold: 0.62, response: 'delight' },
    ],
  ],
  solo: [
    ['wonder', 'I won.', 'ai uAn', { down: [-1, 1], wait: 0.34, restraint: 0.15 }],
    [
      'grin',
      'Did you hear that? I won!',
      'did iu iA dAt ai uAn',
      { gesture: 4, jolt: 5, hold: 0.47 },
    ],
  ],
}
const pause = {
  title: 'One Minute',
  lines: [
    [
      'concern',
      'I can make the next hill.',
      'ai an mE da nEst Il',
      { down: [-1, 3], gesture: 4, restraint: 0.37 },
    ],
    ['kind', 'I know.', 'ai nO', { wait: 0.51, close: true, restraint: 0 }],
    ['wonder', 'Then why are we stopping?', 'den uAi a ui stAmin', { gesture: 1, restraint: 0.32 }],
    [
      'concern',
      'I wanted to see the lights with you.',
      'ai uAntid ta sI da lAits uid iU',
      {
        wait: 0.36,
        down: [0, 3],
        gesture: 5,
        restraint: 0.45,
        to: 'kind',
        change: 3,
        response: 'glow',
      },
    ],
  ],
  solo: [
    [
      'concern',
      'Just one more hill.',
      'dast uAn mO Il',
      { down: [-1, 3], wait: 0.38, restraint: 0.18 },
    ],
    [
      'kind',
      'It can wait a minute.',
      'it an uEt a mInit',
      { gesture: 2, wait: 0.5, restraint: 0.3 },
    ],
  ],
}

function road(s) {
  const { self, party } = s ?? {}
  if (
    s?.town !== null ||
    s.battle ||
    !self ||
    !Number.isSafeInteger(self.hp) ||
    !Number.isSafeInteger(self.maxHp) ||
    self.hp <= 0 ||
    self.maxHp < self.hp ||
    !Number.isSafeInteger(self.kills) ||
    self.kills < 0 ||
    !Array.isArray(party) ||
    !party.length ||
    party.length > 4 ||
    self.name !== party[0]?.name ||
    self.role !== party[0]?.role
  )
    return
  const cast = []
  for (const seat of party) {
    const pilot = pilots.find((p) => p.name === seat?.name && p.role === seat.role)
    if (!pilot || cast.includes(pilot.name)) return
    cast.push(pilot.name)
  }
  const story = self.hp * 3 <= self.maxHp ? pause : self.kills ? cheer : lights
  return { cast, story }
}

export function storyAtRest(s) {
  if (!s?.self) return
  const town = townStory(s)
  if (town) return town
  const trail = road(s)
  if (!trail) return
  const { cast, story } = trail
  const script = cast.length === 1 ? story.solo : story.lines
  const lines = script.map((part, i) =>
    scoreLine(cast.length === 1 ? cast[0] : (cast[i] ?? cast[i % 2]), ...part),
  )
  // Turn back to the captain who needs a rest. Elsewhere let the pilot
  // who just spoke react. A solo speaker continues to face the viewer.
  if (cast.length > 1) {
    lines.at(-1).trailListener = story === pause ? cast[0] : lines.at(-2).speaker
  }
  return { row: 3, title: story.title, cast, lines }
}

// A different team or scene should end the reading even if the captain’s
// revision didn't change. Ordinary polls must keep the acting clock running.
export function stillAtStory(s, play) {
  if (!s?.self || !play) return false
  if (play.lanterns) return stillAtLamps(s, play)
  if (!play.cast) return townStory(s) === play
  const next = road(s)
  return (
    next?.story.title === play.title &&
    next.cast.length === play.cast.length &&
    next.cast.every((name, i) => name === play.cast[i])
  )
}
