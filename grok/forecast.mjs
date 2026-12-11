// A strike may finish an enemy that survives a mark. Retain the cost of
// choosing the weaker move even when the stronger one avoids retaliation.
export function counterWarning(enemy, hp, guarding) {
  const f = enemy.forecast
  if (f.markDamage >= enemy.hp && f.strikeDamage >= enemy.hp)
    return { tone: 'finish', text: 'Strike or Mark finishes · No counter' }
  const loss = guarding ? f.guardedDamage : f.incomingDamage
  const lethal = loss >= hp
  const tone = lethal ? 'charged' : guarding ? 'guarded' : f.charged ? 'charged' : ''
  const suffix = lethal ? ' · Lethal' : guarding ? ' · Guarded' : ''
  const label =
    f.strikeDamage >= enemy.hp
      ? 'Strike finishes · Mark risks '
      : (f.charged ? 'Charged · ' : '') + f.moveName + ' · '
  return { tone, text: label + '−' + loss + ' HP' + suffix }
}
