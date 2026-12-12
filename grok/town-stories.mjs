import { scoreLine } from './actors/diction.mjs'

// Fixed local vignettes. The characters belong to the story at this
// landmark, independently of who is on duty in the player's formation.
const stories = new Map([
  [
    'Cinderwatch',
    {
      title: 'On Three',
      row: 0,
      lines: [
        scoreLine(
          'Ironwright',
          'wry',
          'You look back on three. Every time.',
          'iu lU mA an fdI Efdi tAim',
          { gesture: 4 },
        ),
        scoreLine(
          'Marshal',
          'concern',
          'That’s when I stop hearing your boots.',
          'dats uen ai stAm iAin io mUts',
          { close: true, wait: 0.44, down: [3, 6], gesture: 5, restraint: 0.3 },
        ),
        scoreLine('Ironwright', 'wonder', 'Want me to stamp?', 'uAnt mi tu stAm', {
          to: 'kind',
          change: 1,
          gesture: 3,
          restraint: 0.5,
        }),
        scoreLine('Marshal', 'concern', 'Would you?', 'uUd iU', {
          wait: 0.78,
          down: [-1, 0],
          to: 'kind',
          change: 0,
          restraint: 0,
          response: 'warm',
        }),
      ],
    },
  ],
  [
    "Wayfarer's Rest",
    {
      title: 'The Long Way',
      row: 1,
      lines: [
        scoreLine('Goldveil', 'wry', 'You’ve marked the long way again.', 'iuf mAd da lAn ue aEn', {
          down: [0, 4],
          gesture: 3,
        }),
        scoreLine(
          'Pathfinder',
          'grin',
          'The blackberries should be ripe.',
          'da mlAmidis sud mi dAim',
          { gesture: 1 },
        ),
        scoreLine('Goldveil', 'alert', 'Give them another week.', 'if dem anAda uI', {
          close: true,
          to: 'wry',
          change: 3,
          gesture: 2,
        }),
        scoreLine('Pathfinder', 'wonder', 'You went without me?', 'iU uEnt uidAut mI', {
          wait: 0.42,
          gesture: 3,
          jolt: 1,
          response: 'caught',
        }),
      ],
    },
  ],
  [
    'Dawnpost',
    {
      title: 'The First Verse',
      row: 2,
      lines: [
        scoreLine(
          'Herald',
          'grin',
          'I’ve written two verses for when the pennant goes up.',
          'aif ditn tU fEsis fo uen da mEnant os Am',
          { gesture: 2 },
        ),
        scoreLine('Watchtower', 'kind', 'How does it start?', 'au das it stAt', { gesture: 2 }),
        scoreLine('Herald', 'concern', 'They’re home.', 'de Om', {
          close: true,
          wait: 0.82,
          down: [-1, 1],
          to: 'kind',
          change: 1,
          restraint: 0,
        }),
        scoreLine(
          'Watchtower',
          'concern',
          'Give us a minute after that.',
          'if as a mInit Afta dat',
          { wait: 0.67, down: [0, 4], to: 'kind', change: 4, restraint: 0.35, response: 'quiet' },
        ),
      ],
    },
  ],
])
export function townStory(s) {
  return s?.self?.hp > 0 && !s.battle ? stories.get(s.town) : undefined
}
