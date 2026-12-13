import { scoreLine } from './actors/diction.mjs'

// The first word names the recorded choice. The turn in expression lands
// on the next phrase. No line quotes a Bot or claims an unobserved effect.
const choices = {
  Marshal: {
    ember: ['wonder', 'alert', 'Light the way.', 'lAit da uE'],
    stone: ['concern', 'alert', 'I’ll go first.', 'Ail O fEst'],
    bloom: ['concern', 'kind', 'Catch your breath.', 'Ats io mfEf'],
  },
  Ironwright: {
    ember: ['wry', 'grin', 'Back to the forge!', 'mA tu da fOd'],
    stone: ['wonder', 'wry', 'That’ll hold.', 'dAtl Old'],
    bloom: ['alert', 'kind', 'Steel mends.', 'stIl mEnds'],
  },
  Pathfinder: {
    ember: ['alert', 'grin', 'One more mile!', 'uAn mo mAil'],
    stone: ['wry', 'alert', 'Good footing.', 'Ud fUtin'],
    bloom: ['wonder', 'grin', 'A trail of petals!', 'a tdEl af mEtls'],
  },
  Runekeeper: {
    ember: ['concern', 'wonder', 'The ink glows.', 'di In lOs'],
    stone: ['wonder', 'alert', 'Carve it deep.', 'Af it dIm'],
    bloom: ['concern', 'kind', 'A fresh page.', 'a fdEs mEd'],
  },
  Glasswing: {
    ember: ['wonder', 'wry', 'A second sun.', 'a sEand sAn'],
    stone: ['concern', 'kind', 'Somewhere to land.', 'sAme tu lAnd'],
    bloom: ['wonder', 'grin', 'Wings at last!', 'uIns at lAst'],
  },
  Watchtower: {
    ember: ['concern', 'alert', 'Keep it lit.', 'Im it lIt'],
    stone: ['alert', 'kind', 'First watch.', 'fEst uAt'],
    bloom: ['concern', 'kind', 'Rest easy.', 'dEst Isi'],
  },
  Aegis: {
    ember: ['alert', 'wry', 'I see you now.', 'ai sI iu nAu'],
    stone: ['kind', 'alert', 'Behind me.', 'miAind mI'],
    bloom: ['alert', 'kind', 'We made it.', 'ui mEd it'],
  },
  Thorn: {
    ember: ['wry', 'grin', 'Miss me yet?', 'mIs mi iEt'],
    stone: ['alert', 'wry', 'Did that tickle?', 'did dAt tIal'],
    bloom: ['wry', 'kind', 'Still got thorns.', 'stIl Ot fOns'],
  },
  Astrolabe: {
    ember: ['wonder', 'alert', 'My north star.', 'mai nOf stA'],
    stone: ['concern', 'wry', 'That settles it.', 'dAt sEtls it'],
    bloom: ['alert', 'wonder', 'Count the petals.', 'Aunt da mEtls'],
  },
  Oathkeeper: {
    ember: ['kind', 'alert', 'By this light.', 'mai dis lAit'],
    stone: ['concern', 'alert', 'My word holds.', 'mai uEd Olds'],
    bloom: ['concern', 'kind', 'Take my hand.', 'tE mai And'],
  },
  Goldveil: {
    ember: ['wonder', 'wry', 'Worth every spark.', 'uEf Efdi smA'],
    stone: ['wry', 'grin', 'Solid gold.', 'sAlid Old'],
    bloom: ['alert', 'wry', 'A little extra.', 'a lItl Esta'],
  },
  Augur: {
    ember: ['concern', 'wonder', 'There’s still time.', 'dEs stIl tAim'],
    stone: ['wonder', 'alert', 'It’s time.', 'its tAim'],
    bloom: ['alert', 'kind', 'Spring, at last.', 'smin at lAst'],
  },
  Herald: {
    ember: ['wry', 'grin', 'They’ll see us now!', 'dEl sI as nAu'],
    stone: ['wonder', 'alert', 'Sound the bell!', 'sAund da mEl'],
    bloom: ['wonder', 'grin', 'Here comes the sun!', 'Ia ams da sAn'],
  },
}

const words = {
  ember: ['Ember', 'Ema'],
  stone: ['Stone', 'stOn'],
  bloom: ['Bloom', 'mlUm'],
}

export function firstSigilLine(name, sigil) {
  const [mood, to, text, sounds] = choices[name][sigil]
  const [title, word] = words[sigil]
  const line = scoreLine(name, mood, title + '. ' + text, word + ' ' + sounds, {
    close: true, to, change: 1, gesture: 1, wait: 0.11, hold: 0.36,
    restraint: sigil === 'stone' ? 0.55 : 0.78,
  })
  return { ...line, sigil }
}
