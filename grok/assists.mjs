// A contribution can expire, lose its place to another guest, or go unpaid
// because its captain never landed a hit. Only payment enters the guest's log.
// Keep the existing five-column credit table writable by earlier Workers.
export const assistTables = `
  CREATE TABLE IF NOT EXISTS assist_turn(
    enemy TEXT, life INTEGER, captain TEXT, guest TEXT, rev INTEGER NOT NULL, action TEXT NOT NULL,
    PRIMARY KEY(enemy,life,captain,guest),
    FOREIGN KEY(enemy,life,captain,guest)
      REFERENCES companion_credit(enemy,life,captain,guest) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS assist_award(
    player TEXT, total INTEGER, earned INTEGER NOT NULL, foe TEXT NOT NULL,
    captain TEXT, rev INTEGER, action TEXT, PRIMARY KEY(player,total)
  );
`

export function rememberTurn(sql, enemy, life, captain, guest, now, action) {
  const key = [enemy, life, captain.id, guest]
  sql.exec('INSERT OR REPLACE INTO companion_credit VALUES(?,?,?,?,?)', ...key, now)
  sql.exec('INSERT INTO assist_turn VALUES(?,?,?,?,?,?)', ...key, captain.rev, action)
}

export function payGuests(sql, enemy, life, cutoff, finisher, slots, earned, changed) {
  if (!slots) return
  // Rank eligible contributions, not every turn that a guest ever played.
  // Two captains can share a guest. Pick one example per paid guest, breaking
  // same-ms ties by insertion order. This does not change reward priority.
  const recipients = sql
    .exec(
      `WITH ranked AS (
       SELECT c.*, ROW_NUMBER() OVER (PARTITION BY c.guest ORDER BY c.time DESC,c.rowid DESC) AS n
       FROM companion_credit c
       JOIN hits h ON h.enemy=c.enemy AND h.player=c.captain AND h.time>=?
       WHERE c.enemy=? AND c.life=? AND c.time>=?
       AND NOT EXISTS (SELECT 1 FROM hits d WHERE d.enemy=c.enemy AND d.player=c.guest AND d.time>=?)
     )
     SELECT r.guest,t.captain,t.rev,t.action FROM ranked r
     LEFT JOIN assist_turn t USING(enemy,life,captain,guest)
     WHERE r.n=1 ORDER BY (r.guest=?) DESC,r.time DESC,r.guest LIMIT ?`,
      cutoff,
      enemy.id,
      life,
      cutoff,
      cutoff,
      finisher ?? null,
      slots,
    )
    .toArray()
  for (const { guest, captain, rev, action } of recipients) {
    const [paid] = sql
      .exec(
        'UPDATE players SET xp=xp+?,level=1+CAST((xp+?)/50 AS INTEGER) WHERE id=? RETURNING xp',
        earned,
        earned,
        guest,
      )
      .toArray()
    if (!paid) continue
    // The guest's revision need not move when someone else finishes the fight.
    // The post-payment XP total strictly increases on a paid save.
    sql.exec(
      'INSERT INTO assist_award VALUES(?,?,?,?,?,?,?)',
      guest,
      paid.xp,
      earned,
      enemy.name,
      captain,
      rev,
      action,
    )
    sql.exec(
      `DELETE FROM assist_award WHERE player=? AND total<=(
      SELECT total FROM assist_award WHERE player=? ORDER BY total DESC LIMIT 1 OFFSET 4)`,
      guest,
      guest,
    )
    changed.add(guest)
  }
}

export function readAssists(sql, player) {
  const rows = sql
    .exec(
      'SELECT foe,earned,total,captain,rev,action FROM assist_award WHERE player=? ORDER BY total DESC LIMIT 4',
      player,
    )
    .toArray()
  // Older Workers never recorded an action. Do not guess from public replay.
  if (rows.length)
    return rows.map(({ foe, earned, total, captain, rev, action }) => ({
      foe,
      earned,
      total,
      ...(action && { captain, rev, action }),
    }))
}
