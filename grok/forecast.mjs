// A strike may finish an enemy that survives a mark. Retain the cost of
// choosing the weaker move even when the stronger one avoids retaliation.
export function counterWarning(enemy, hp, guarding) {
  const f = enemy.forecast
  const sureStrike = (f.unmarkedStrikeDamage ?? f.strikeDamage) >= enemy.hp
  const sureMark = (f.unmarkedMarkDamage ?? f.markDamage) >= enemy.hp
  if (sureMark && sureStrike)
    return { tone: 'finish', text: 'Strike or Mark finishes · No counter' }
  const loss = guarding ? f.guardedDamage : f.incomingDamage
  const lethal = loss >= hp
  const tone = lethal ? 'charged' : guarding ? 'guarded' : f.charged ? 'charged' : ''
  const suffix = lethal ? ' · Lethal' : guarding ? ' · Guarded' : ''
  if (f.strikeDamage >= enemy.hp && !sureStrike)
    return { tone, text: 'Strike needs Mark · If expired −' + loss + ' HP' + suffix }
  if (f.markDamage >= enemy.hp && !sureMark)
    return { tone, text: 'Strike finishes · Mark may cost −' + loss + ' HP' + suffix }
  const label =
    f.strikeDamage >= enemy.hp
      ? 'Strike finishes · Mark risks '
      : (f.charged ? 'Charged · ' : '') + f.moveName + ' · '
  return { tone, text: label + '−' + loss + ' HP' + suffix }
}
