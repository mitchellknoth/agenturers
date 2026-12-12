// One opt-in row per captain. Life numbers come from the enemy row on entry
// to combat, before a finishing blow increments it.
export const regentId = 'e-43'
export const hallAction = action => action === 'pin_bell' || action === 'mount_pennant'
export const inHall = (p, mode) => Boolean(p.hp && mode?.town === 'Dawnpost' && !mode.battle)

export function hallView(contract, regent, now, cutoff, inTown) {
  if (!contract && !inTown) return null
  const sameLife = contract?.life === regent.life
  const status = contract?.status ?? 'available'
  const hit = sameLife && contract.hit !== null && contract.hit >= cutoff
  return {
    target: regentId, status, counter: regent.phase + 1,
    guarded: Boolean(sameLife && contract.guarded),
    hit: Boolean(hit), hitMs: hit ? contract.hit - cutoff : 0,
    forfeited: Boolean(sameLife && contract.forfeited),
    alive: regent.hp > 0 || (regent.until > 0 && regent.until <= now)
  }
}

export function bellTurn(sql, player, life, now, hit, guarded) {
  if (!hit && !guarded) return
  sql.exec(`UPDATE bell_contract SET life=?,forfeited=0,
    guarded=CASE WHEN ? THEN 1 WHEN life=? THEN guarded ELSE 0 END,
    hit=CASE WHEN ? THEN ? WHEN life=? THEN hit ELSE NULL END
    WHERE player=? AND status='pinned' AND (life<>? OR forfeited=0)`,
    life, Number(guarded), life, Number(hit), now, life, player, life)
}

export function forfeitBell(sql, player, regentBattle) {
  sql.exec(`UPDATE bell_contract SET life=(SELECT life FROM enemies WHERE id=?),forfeited=1,guarded=0,hit=NULL
    WHERE player=? AND status='pinned' AND (? OR
      (life=(SELECT life FROM enemies WHERE id=?) AND (guarded=1 OR hit IS NOT NULL)))`,
    regentId, player, Number(regentBattle), regentId)
}

export function settleBell(sql, life, cutoff) {
  sql.exec(`UPDATE bell_contract SET status='won',guarded=0,hit=NULL
    WHERE player IN (SELECT player FROM hits WHERE enemy=? AND time>=?)
    AND status='pinned' AND life=? AND guarded=1 AND hit>=? AND forfeited=0`,
    regentId, cutoff, life, cutoff)
}
