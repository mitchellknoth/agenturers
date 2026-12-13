// Small acting scores for the public pilots. Every cue falls on a word,
// so a slower pilot can hold the thought without delaying the move.
// Guard, Mark and Rest follow the three Strike readings in Inspect.
export const actionNames = ['guard', 'mark', 'rest']

const lines = {
  Marshal: {
    guard: ['alert', 'Stay close. I’m here.', 'stE lOs aim iE', { to: 'kind', change: 2, gesture: 1 }],
    mark: ['wonder', 'There. On my signal.', 'dE on mai sInal', { to: 'alert', change: 1, gesture: 3 }],
    rest: ['concern', 'Just… one breath.', 'dast uAn mdEf', { to: 'kind', change: 2, down: [-1, 2] }],
  },
  Ironwright: {
    guard: ['concern', 'Easy. I’ve got this.', 'Isi aif At dis', { to: 'kind', change: 1, down: [-1, 1] }],
    mark: ['alert', 'A crack. Right there.', 'a dA dAit dE', { to: 'wry', change: 2, gesture: 3 }],
    rest: ['wry', 'Ah. Loose buckle.', 'A lUs mAal', { to: 'concern', change: 1, down: [1, 3] }],
  },
  Pathfinder: {
    guard: ['wonder', 'Whoa! Too close.', 'uO tU lOs', { to: 'grin', change: 1, jolt: 0 }],
    mark: ['wonder', 'There! See the glint?', 'dE si da lInt', { to: 'wry', change: 1, jolt: 0 }],
    rest: ['wry', 'One hill. Maybe two.', 'uAn il mEmi tU', { to: 'concern', change: 2, wait: 0.22 }],
  },
  Runekeeper: {
    guard: ['alert', 'This rune means stay.', 'dis dUn mins stE', { to: 'kind', change: 3, gesture: 1 }],
    mark: ['wry', 'Watch where the ink goes.', 'uAt ue da In Os', { to: 'alert', change: 3, gesture: 3 }],
    rest: ['concern', 'Out of ink. Again.', 'Aut af In aEn', { to: 'wry', change: 3, down: [-1, 3] }],
  },
  Glasswing: {
    guard: ['concern', 'Fold the wings. Wait.', 'fOld da uIns uEt', { to: 'alert', change: 2, gesture: 0 }],
    mark: ['wonder', 'A gap in the glare!', 'a Am in da lE', { to: 'alert', change: 3, gesture: 1 }],
    rest: ['alert', 'Let my eyes adjust.', 'let mai Ais adAst', { to: 'kind', change: 2, down: [0, 3] }],
  },
  Watchtower: {
    guard: ['alert', 'Heads down. You too.', 'Eds dAun iu tU', { to: 'concern', change: 2, gesture: 0 }],
    mark: ['concern', 'Movement. Left side.', 'mUfment lEft sAid', { to: 'alert', change: 1, gesture: 1 }],
    rest: ['concern', 'All here? Good.', 'Ol iE Ud', { to: 'kind', change: 2, wait: 0.2 }],
  },
  Aegis: {
    guard: ['concern', 'Behind me. Stay low.', 'miAind mI stE lO', { to: 'alert', change: 2, gesture: 1 }],
    mark: ['alert', 'I found the breach.', 'ai fAund da mdIts', { to: 'wry', change: 1, gesture: 3 }],
    rest: ['alert', 'You’re safe. My turn.', 'io sEf mai tEn', { to: 'kind', change: 1, down: [2, 4] }],
  },
  Thorn: {
    guard: ['wry', 'Try it. I dare you.', 'tdAi it ai dE iu', { to: 'alert', change: 3, gesture: 3 }],
    mark: ['alert', 'Oh, lovely blind spot.', 'O lAfli mlAind smAt', { to: 'grin', change: 1, jolt: 2 }],
    rest: ['concern', 'I meant to duck.', 'ai mEnt ta dA', { to: 'wry', change: 1, wait: 0.28, look: 'avert' }],
  },
  Astrolabe: {
    guard: ['concern', 'Three… two… now!', 'fdI tU nAu', { to: 'alert', change: 2, gesture: 2 }],
    mark: ['wonder', 'Just below that star.', 'dast milO dat stA', { to: 'alert', change: 2, gesture: 3 }],
    rest: ['alert', 'I… lost count.', 'Ai lAst Aunt', { to: 'concern', change: 1, down: [1, 3], look: 'count' }],
  },
  Oathkeeper: {
    guard: ['kind', 'I said I’d stay.', 'ai sEd aid stE', { to: 'alert', change: 3, gesture: 1 }],
    mark: ['concern', 'There’s our way out.', 'des Au uE Aut', { to: 'kind', change: 2, gesture: 2 }],
    rest: ['alert', 'A moment. I promise.', 'a mOment ai mdAmis', { to: 'kind', change: 2, wait: 0.27 }],
  },
  Goldveil: {
    guard: ['wonder', 'Oh, that’ll cost you.', 'O datl Ast iu', { to: 'wry', change: 2, gesture: 2 }],
    mark: ['alert', 'Something shiny!', 'sAmdi sAini', { to: 'grin', change: 1, gesture: 1, look: 'notice' }],
    rest: ['wry', 'I charge by the breath.', 'ai tAd mai da mdEf', { to: 'kind', change: 4, wait: 0.18 }],
  },
  Augur: {
    guard: ['concern', 'Here it comes again.', 'iE it Ams aEn', { to: 'alert', change: 2, gesture: 2 }],
    mark: ['alert', 'Now. See it turn?', 'nAu si it tEn', { to: 'wonder', change: 1, gesture: 0 }],
    rest: ['concern', 'Hush… it’s passing.', 'As its mAsin', { to: 'kind', change: 2, down: [-1, 2] }],
  },
  Herald: {
    guard: ['grin', 'Quiet. Hear that?', 'uAiat iE dat', { to: 'alert', change: 1, gesture: 0, look: 'hear' }],
    mark: ['wonder', 'Over there! Look!', 'Ofa dE lU', { to: 'grin', change: 2, gesture: 2 }],
    rest: ['alert', 'Saving my voice.', 'sEfin mai fOis', { to: 'wry', change: 1, wait: 0.35 }],
  },
}

export function partyLine(name, action) {
  const [mood, text, sounds, direction] = lines[name][action]
  // A recovering fighter saves the big gesture for the next turn.
  return [mood, text, sounds, action === 'rest' ? { restraint: 0.18, ...direction } : direction]
}
