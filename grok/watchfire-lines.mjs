import { decisionBy } from './decisions.mjs'
import { pilots } from './pilots.mjs'
import { hunts } from './regions.mjs'

// The journal stores a demonstrated signal, never a pilot's private build.
// An ordinary trained Guard can also set up Cover. Only a committed signal
// on the owner's own seat gets a personal performance.
export function lessonFor(entry, captain) {
  const { signal, member, action, turn, before, after, response } = entry
  if ((signal !== 'shelter' && signal !== 'flare') || !captain ||
      action !== 'guard' || !Number.isSafeInteger(turn) || turn < 1 ||
      !pilots.some(p => p.name === member?.name && p.role === member.role) ||
      !hunts.some(h => h.id === response?.foe?.id && h.kind === response.foe.kind) ||
      !before || before.guarding || !(after?.hp > 0) || after.rev !== before.rev + 1 ||
      !Number.isSafeInteger(response.damage) || response.damage < 0 ||
      before.hp - response.damage !== after.hp ||
      (signal === 'shelter' && entry.setup !== 'cover')) return
  const who = decisionBy(entry)
  if (who === 'linked' && member.name !== captain.name) return signal
  if (who === 'captain' && member.name === captain.name && member.role === captain.role &&
      before.level >= 3) return signal
}

export const lessons = ['shelter', 'flare']

// Each voice has a protective reading and a call to follow the light.
// Word indices place the change of expression and the shoulder accent.
const lines = {
  Marshal: {
    shelter: ['alert', 'On me. Shoulder to shoulder.', 'on mI sOlda tu sOlda', 'kind', 2, 2],
    flare: ['alert', 'Eyes up. Follow my light!', 'Ais am fAlo mai lAit', 'wry', 2, 4],
  },
  Ironwright: {
    shelter: ['concern', 'Come closer. I built it for two.', 'am lOsa ai mIlt it fo tU', 'kind', 3, 1],
    flare: ['wonder', 'There! Follow the sparks.', 'dE fAlo da smAts', 'wry', 1, 3],
  },
  Pathfinder: {
    shelter: ['wonder', 'Psst. A shortcut under here.', 'mst a sOtat anda iE', 'grin', 2, 4],
    flare: ['wonder', 'Oh! A trail of embers!', 'O a tdEl af Emas', 'grin', 2, 2],
  },
  Runekeeper: {
    shelter: ['concern', 'One more name fits here.', 'uAn mo nEm fits iE', 'kind', 3, 2],
    flare: ['wry', 'Read the burning letter!', 'dId da mEni lEta', 'alert', 2, 2],
  },
  Glasswing: {
    shelter: ['concern', 'Easy now. Under my wing.', 'Isi nAu Anda mai uIn', 'kind', 2, 2],
    flare: ['wonder', 'Look! A thread of gold.', 'lU a fdEd af Old', 'alert', 2, 4],
  },
  Watchtower: {
    shelter: ['alert', 'All accounted for? Good.', 'Ol aAuntid fo Ud', 'kind', 3, 1],
    flare: ['alert', 'Beacon lit. Can you see it?', 'mIan lIt an iu sI it', 'wonder', 2, 1],
  },
  Aegis: {
    shelter: ['alert', 'Left side. I’ve got you.', 'lEft sAid aif Ot iu', 'kind', 2, 1],
    flare: ['concern', 'That flash. Right there!', 'dat flAs dAit dE', 'alert', 2, 3],
  },
  Thorn: {
    shelter: ['wry', 'Room for one. Don’t tell.', 'dUm fo uAn dOnt tEl', 'kind', 2, 2],
    flare: ['wry', 'Smile. You’re glowing.', 'smAil io lOin', 'grin', 2, 2],
  },
  Astrolabe: {
    shelter: ['alert', 'Two in orbit. Steady.', 'tU in Omit stEdi', 'kind', 3, 2],
    flare: ['wonder', 'A new star! North of us.', 'a nU stA nOf af as', 'alert', 3, 2],
  },
  Oathkeeper: {
    shelter: ['alert', 'As promised. Stay near.', 'as mdAmist stE nIa', 'kind', 2, 1],
    flare: ['concern', 'There. Our guiding light.', 'dE aUa Aidi lAit', 'alert', 1, 3],
  },
  Goldveil: {
    shelter: ['wry', 'For you? On the house.', 'fo iU On da Aus', 'grin', 2, 1],
    flare: ['wonder', 'There’s our silver lining!', 'dEs aUa sIlfa lAini', 'wry', 2, 2],
  },
  Augur: {
    shelter: ['concern', 'I saw this. Step in.', 'ai sO dis stEm In', 'kind', 3, 3],
    flare: ['alert', 'Just as I saw it. Now!', 'dast as ai sO it nAu', 'wry', 5, 5],
  },
  Herald: {
    shelter: ['alert', 'Make way! One more, here.', 'mE uE uAn mo iE', 'grin', 2, 3],
    flare: ['wonder', 'Light the whole valley!', 'lAit da Ol fAli', 'grin', 2, 2],
  },
}

export function lessonLine(name, signal, withCaptain = false) {
  const [mood, words, sounds, to, change, gesture] = lines[name][signal]
  const calm = signal === 'shelter'
  return [mood, words, sounds, {
    to, change, gesture, look: signal, response: calm && withCaptain ? 'shelter' : undefined,
    wait: calm ? 0.18 : 0.05,
    hold: calm ? 0.5 : 0.28, restraint: calm ? 0.45 : 0.86,
  }]
}
