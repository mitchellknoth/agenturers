// Store only canonical seats, enemy identity/generation and committed numbers.
import { pilots } from './pilots.mjs'
import { hunts } from './regions.mjs'

function example({ action, before, after, member, foe, damage, counter, response, heal }, life) {
  const { sigil } = before
  if (!before.hp) return
  const enemy = foe ?? response?.foe
  let effect
  if (sigil === 'ember' && action === 'strike' && damage > 0) {
    effect = { damage, finished: damage === foe.hp }
  } else if (sigil === 'stone' && (counter ?? response?.damage) > 0) {
    effect = { counter: counter ?? response.damage }
  } else if (sigil === 'bloom' && action === 'rest') {
    const restored = enemy ? heal : after.hp - before.hp
    if (!(restored > 12)) return
    effect = { heal: restored }
  } else return
  const seat = pilots.find(p => p.name === member?.name && p.role === member.role)?.name ?? 'Leader'
  return { rev: after.rev, seat, enemy: enemy?.id ?? null, life, kind: enemy?.kind,
    sigil, action, hp: after.hp, ...effect }
}

export function rememberSigil(room, id, entry, life) {
  const { action, before, after } = entry
  if (!before.sigil && action !== 'attune') return
  const moment = example(entry, life)
  if (!moment && action !== 'attune') {
    room.sql.exec('UPDATE sigil_record SET choice=CASE WHEN rev=? THEN choice END, rev=? WHERE player=?',
      before.rev, after.rev, id)
    return
  }
  const row = room.first('SELECT * FROM sigil_record WHERE player=?', id)
  const moments = row ? JSON.parse(row.moments) : []
  const repeated = moment && (moment.enemy
    ? moments.some(m => m.enemy === moment.enemy && m.life === life)
    : moments.at(-1)?.enemy === null)
  if (moment && !repeated) {
    moments.push(moment)
    if (moments.length > 3) moments.shift()
  }
  // A rollback may switch away and back. Equality of sigils alone cannot date this choice.
  const choice = action === 'attune' ? JSON.stringify({ sigil: after.sigil, rev: after.rev, level: after.level })
    : row?.rev === before.rev ? row.choice : null
  room.sql.exec('INSERT OR REPLACE INTO sigil_record(player,rev,choice,moments) VALUES(?,?,?,?)',
    id, after.rev, choice, JSON.stringify(moments))
}

export function readSigilRecord(room, hero) {
  const row = room.first('SELECT rev,choice,moments FROM sigil_record WHERE player=?', hero.id)
  if (!row) return
  const saved = row.choice && JSON.parse(row.choice)
  const choice = row.rev === hero.rev && saved?.sigil === hero.sigil
    ? { rev: saved.rev, level: saved.level, sigil: saved.sigil } : null
  const moments = JSON.parse(row.moments).map(m => {
    const foe = m.enemy ? hunts.find(h => h.id === m.enemy)?.name ?? m.kind + ' ' + (Number(m.enemy.slice(2)) + 1) : null
    const effect = m.sigil === 'ember' ? { damage: m.damage, finished: m.finished }
      : m.sigil === 'stone' ? { counter: m.counter } : { heal: m.heal }
    return { rev: m.rev, seat: m.seat, foe, sigil: m.sigil, action: m.action, hp: m.hp, ...effect }
  })
  return { choice, moments }
}
