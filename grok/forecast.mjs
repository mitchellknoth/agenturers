// Training can make either attack the finisher. Compare each move with
// its own post-expiry forecast before promising that it avoids a counter.
export function counterWarning(enemy, hp, guarding) {
  const f = enemy.forecast
  const sureStrike = (f.unmarkedStrikeDamage ?? f.strikeDamage) >= enemy.hp
  const sureMark = (f.unmarkedMarkDamage ?? f.markDamage) >= enemy.hp
  if (sureMark && sureStrike)
    return { tone: 'finish', text: 'Strike or Mark finishes · No counter' }
  const loss = f.attackCounterDamage ?? (guarding ? f.guardedDamage : f.incomingDamage)
  const lethal = loss >= hp
  const tone = lethal ? 'charged' : guarding ? 'guarded' : f.charged ? 'charged' : ''
  const suffix = lethal ? ' · Lethal' : guarding ? ' · Guarded' : ''
  const strikeFinishes = f.strikeDamage >= enemy.hp
  const markFinishes = f.markDamage >= enemy.hp
  let label = (f.charged ? 'Charged · ' : '') + f.moveName + ' · '
  if (sureStrike) label = markFinishes ? 'Strike finishes · Mark may cost ' : 'Strike finishes · Mark risks '
  else if (sureMark) label = strikeFinishes ? 'Mark finishes · Strike may cost ' : 'Mark finishes · Strike risks '
  else if (strikeFinishes && markFinishes) label = 'Both need Mark · If expired '
  else if (strikeFinishes) label = 'Strike needs Mark · If expired '
  else if (markFinishes) label = 'Only marked Mark finishes · Otherwise '
  return { tone, text: label + '−' + loss + ' HP' + suffix }
}
