export function runeResult(rune) {
  if (!rune) return ''
  const effect = rune.skill === 'dawn' ? 'Dawn · Mark dealt ' + rune.amount + ' extra damage'
    : 'Dusk · Mark saved ' + rune.amount + ' HP'
  return rune.foe ? effect + ' against ' + rune.foe : effect
}
