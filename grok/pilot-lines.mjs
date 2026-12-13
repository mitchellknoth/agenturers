import { decisionBy } from './decisions.mjs'
import { pilots } from './pilots.mjs'

// Two readings for an explicit pilot decision. No public label, chat or
// arbitrary command text ever enters a performance.
const readings = {
  Marshal: {
    measured: ['concern', 'Wait for my hand.', 'uEt fo mai And', { gesture: 3, to: 'alert', change: 2, look: 'hold' }],
    bold: ['alert', 'With me! Now!', 'uIf mI nAu', { jolt: 2, gesture: 2 }],
  },
  Ironwright: {
    measured: ['wonder', 'That joint is loose.', 'dat dOint is lUs', { down: [0, 2], to: 'wry', change: 3 }],
    bold: ['wry', 'Let’s see it buckle!', 'lEts si it mAul', { to: 'grin', change: 3, jolt: 3 }],
  },
  Pathfinder: {
    measured: ['alert', 'Past the shadow… now.', 'mAst da sAdo nAu', { down: [1, 3], gesture: 3 }],
    bold: ['grin', 'Catch me if you can!', 'Ats mi if iu An', { jolt: 0, gesture: 4 }],
  },
  Runekeeper: {
    measured: ['kind', 'One stroke, just here.', 'uAn stO dAst iA', { down: [-1, 2], to: 'alert', change: 2 }],
    bold: ['alert', 'In ink and thunder!', 'in In and fAnda', { gesture: 3, to: 'grin', change: 3, jolt: 3 }],
  },
  Glasswing: {
    measured: ['wonder', 'See that hairline crack?', 'sI dat Elain A', { down: [0, 2], gesture: 2 }],
    bold: ['grin', 'Watch the seams fly!', 'uAt da sIms flAi', { jolt: 3, gesture: 3 }],
  },
  Watchtower: {
    measured: ['concern', 'I see an opening.', 'ai sI an Omanin', { to: 'kind', change: 3, gesture: 3 }],
    bold: ['alert', 'Behind me. Now!', 'miAind mI nAu', { jolt: 2, gesture: 2 }],
  },
  Aegis: {
    measured: ['kind', 'Keep to my left.', 'Im tu mai lEft', { down: [0, 2], to: 'alert', change: 3 }],
    bold: ['alert', 'Nobody gets past me!', 'nOmdi ets mAst mI', { gesture: 2, jolt: 2 }],
  },
  Thorn: {
    measured: ['wry', 'Mind the little thorn.', 'mAind da litl fOn', { down: [1, 3], gesture: 3 }],
    bold: ['grin', 'Oh, this’ll sting!', 'O disl stIn', { jolt: 2, gesture: 2 }],
  },
  Astrolabe: {
    measured: ['wonder', 'There. The stars align.', 'dE da stAs alAin', { to: 'kind', change: 3, gesture: 2 }],
    bold: ['alert', 'Even stars can fall!', 'Ifan stAs an fOl', { gesture: 3, to: 'wry', change: 3 }],
  },
  Oathkeeper: {
    measured: ['kind', 'Steady. I gave my word.', 'stEdi ai Ef mai uEd', { down: [1, 3], to: 'alert', change: 4 }],
    bold: ['alert', 'This is my promise!', 'dIs is mai mOmis', { gesture: 2, jolt: 3, look: 'vow' }],
  },
  Goldveil: {
    measured: ['wry', 'Don’t blink just yet.', 'dOnt mlin dast iEt', { gesture: 1, to: 'kind', change: 3 }],
    bold: ['grin', 'Eyes on me, darling!', 'Ais an mI dAlin', { jolt: 2, gesture: 2 }],
  },
  Augur: {
    measured: ['concern', 'I’ve seen this opening.', 'aif sIn dis Omanin', { to: 'wonder', change: 3 }],
    bold: ['grin', 'Let’s change the ending!', 'lEts tEind da Endin', { jolt: 1, gesture: 3 }],
  },
  Herald: {
    measured: ['wonder', 'Hush. Hear that echo?', 'As iA dat Eo', { down: [0, 1], gesture: 1 }],
    bold: ['grin', 'Let them hear us!', 'lEt dem iA As', { jolt: 2, gesture: 2 }],
  },
}

export const styles = { measured: 'Measured', bold: 'Bold' }

// A captain covering a linked seat cannot speak for that guest. Use the
// recorded seat and route, never the current assignment after a town swap.
export function deliveryFor(entry, captain) {
  const { action, member, delivery, via, turn, foe } = entry
  if (!captain || action !== 'strike' || !foe || !Number.isSafeInteger(turn) || turn < 1 ||
      (delivery !== 'measured' && delivery !== 'bold') ||
      !pilots.some(p => p.name === member?.name && p.role === member.role)) return
  const who = decisionBy(entry)
  if (who === 'linked' && member.name !== captain.name) return delivery
  if (who === 'captain' && via === 'act_in_world' && member.name === captain.name &&
      member.role === captain.role) return delivery
}

export function pilotLine(name, delivery) {
  const [mood, text, sounds, direction] = readings[name][delivery]
  const timing = delivery === 'measured' ? { wait: 0.21, restraint: 0.28, hold: 0.47 } : { hold: 0.24 }
  return [mood, text, sounds, { ...timing, ...direction }]
}
