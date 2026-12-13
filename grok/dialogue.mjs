import { scoreLine } from './actors/diction.mjs'

// Each opening is cut for its speaker. The bell, the animal and the
// missing glove are the same story whether one or four pilots are here.
const first = {
  Marshal: ['alert', 'Wait. There’s a bell under the bridge.', 'uEt des a mEl ada da mids'],
  Ironwright: [
    'concern',
    'That bell… it’s caught between the slats.',
    'dat mEl its Ot mitin da slAts',
  ],
  Pathfinder: [
    'wonder',
    'Hear that? A tiny bell, right below us.',
    'iA dat a tAni mEl dAt milO as',
  ],
  Runekeeper: ['alert', 'A bell. Under the bridge. Hold still.', 'a mEl Ada da mits Old stil'],
  Glasswing: ['concern', 'Oh… that little bell sounds so close.', 'O dat litl mEl saunds so lOs'],
  Watchtower: ['alert', 'Stop. Something rang beneath us.', 'stAm samfI dAn minIf as'],
  Aegis: ['concern', 'A bell down there? Let me look.', 'a mEl dAu de let mi lU'],
  Thorn: ['wry', 'Hear that bell? I think we’ve got company.', 'iA dat mEl ai fin uif at Ammani'],
  Astrolabe: ['wonder', 'Three rings. A pause. Three more.', 'fdI dis a mOs fdi mO'],
  Oathkeeper: ['concern', 'That bell again… someone needs help.', 'dat mEl aen samuan dIds elm'],
  Goldveil: ['wry', 'A silver bell under a bridge? Odd.', 'a sIlfa mEl ada a mits Ad'],
  Augur: ['wonder', 'I dreamt of that sound. A little bell.', 'Ai dimt af dat sAu a litl mEl'],
  Herald: ['alert', 'Quiet! Listen for the bell below us.', 'uAit lisn fo da mEl milO as'],
}

const answer = {
  Marshal: ['alert', 'There. A collar caught on a nail.', 'dE a Ala Ot on a dEl'],
  Ironwright: [
    'concern',
    'Easy, now. Let me get that buckle loose.',
    'Isi nAu lEt mi et dat mAl lUs',
  ],
  Pathfinder: ['wonder', 'Something’s wriggling in the reeds!', 'sAmfis didli in da dIts'],
  Runekeeper: [
    'wry',
    'A very small monster, by the sound of it.',
    'a fEdi smOl mAnsta mai da sAu af it',
  ],
  Glasswing: ['concern', 'I see a collar. It’s caught.', 'ai sI a Ala its Ot'],
  Watchtower: ['alert', 'Keep back. That plank is loose.', 'Im mA dat mlAn is lUs'],
  Aegis: ['concern', 'Something’s stuck. Easy, little one.', 'sAmfis stA Isi litl uan'],
  Thorn: ['grin', 'Look at that tail go!', 'lU at dat tEl O'],
  Astrolabe: ['wonder', 'The bell moves when I whistle.', 'da mEl mUfs uen ai uIsl'],
  Oathkeeper: ['concern', 'I hear breathing. Easy now.', 'ai iA mdIfi Isi nAu'],
  Goldveil: ['wry', 'Two bright eyes. No nearby owner.', 'tU mdAt Ais dO niamai Ona'],
  Augur: ['wonder', 'Look, it’s wearing a red collar.', 'lU its uedi a dEd Ala'],
  Herald: ['grin', 'Hello down there! Can you hear me?', 'alO dAu de an iu iA mi'],
}

const ending = {
  Marshal: ['kind', 'All right, pup. You can ride in my hood.', 'Ol dAt mam iu an dAi in mai Ud'],
  Ironwright: ['kind', 'Easy, pup. I’ll mend that buckle.', 'Isi mam Ail mEnd dat mAl'],
  Pathfinder: ['grin', 'Look at those paws! He’ll outgrow us.', 'lU at dos mOs il Autdo as'],
  Runekeeper: ['kind', 'He’s asleep in it. Give him a minute.', 'is aslIm in it if im a mInit'],
  Glasswing: ['kind', 'He’s shaking. Come here, little star.', 'is sEti am iA litl stA'],
  Watchtower: ['wry', 'Fine. But he takes first watch.', 'fAin mat i tEs fest uAts'],
  Aegis: ['kind', 'There. You’re safe on my shoulder.', 'dE iO sEf on mai sOlda'],
  Thorn: ['grin', 'Oh, I like him. Can we keep him?', 'O ai lAi im an ui Im im'],
  Astrolabe: ['wonder', 'A tail like a comet. That’s your name!', 'a tEl lai a Amet dats io nEm'],
  Oathkeeper: ['kind', 'We’ll find your home. I promise.', 'uil fAind io Om ai mdAmis'],
  Goldveil: ['wry', 'Fine. Half my breakfast. No more.', 'fAin Af mai mdEfast nO mO'],
  Augur: ['kind', 'Ah. So that’s who I was waiting for.', 'A so dAts u ai uas uEti fo'],
  Herald: ['grin', 'What a voice! Sing that bit again!', 'uAt a fOis sI dat mit aEn'],
}

export function atBridge(party) {
  const [lead, second, third, fourth] = party
  if (!lead || party.length > 4 || party.some((name) => !Object.hasOwn(first, name))) return []
  const opening = first[lead]
  const look = lead === 'Marshal' ? 4 : Math.floor(opening[1].split(' ').length * 0.55)
  const lines = [
    scoreLine(lead, ...opening, {
      down: [look, Infinity],
      gesture: 0,
      hold: lead === 'Marshal' ? 0.81 : 0.4,
    }),
  ]
  if (second)
    lines.push(
      scoreLine(second, ...answer[second], {
        down: [0, 4],
        gesture: second === 'Ironwright' ? 4 : 1,
      }),
    )
  lines.push(
    scoreLine(
      third || lead,
      'wonder',
      'Oh! A pup. He’s licking my chin.',
      'O a mAm is lIti mai tsIn',
      {
        down: [0, 3],
        to: 'grin',
        change: 2,
        jolt: 3,
        gesture: 3,
        hold: 0.59,
        response: 'delight',
      },
    ),
  )
  lines.at(-1).puppy = true
  const owner = fourth || second || lead
  lines.push(
    owner === 'Runekeeper'
      ? scoreLine(
          owner,
          'wonder',
          'My glove. I owe the ferryman an apology.',
          'mAi lAf ai O da fEdiman an amAladi',
          { down: [0, 2], to: 'wry', change: 3, gesture: 1, hold: 0.8 },
        )
      : scoreLine(
          owner,
          'wry',
          'So that’s where my other glove went.',
          'sO dats ue mai Ada lAf uEnt',
          { down: [3, 7], gesture: 4 },
        ),
  )
  lines.push(
    scoreLine(lead, ...ending[lead], { down: [1, 4], gesture: lead === 'Marshal' ? 5 : 1 }),
  )
  return lines
}
