import { sigilOrder } from './orders.mjs'

const sigils = ['ember', 'stone', 'bloom']
const actions = ['strike', 'mark', 'guard', 'rest']
const positive = (n) => Number.isSafeInteger(n) && n > 0
const cap = (s) => s[0].toUpperCase() + s.slice(1)

export function reviewedChoice(self, record) {
  const c = record?.choice
  return c?.sigil === self.sigil &&
    positive(c?.rev) &&
    c.rev <= self.rev &&
    positive(c.level) &&
    c.level >= 2 &&
    c.level <= self.level
    ? c
    : null
}

// Only use this for a command result. A full look that has no history is
// authoritative. An unseen revision might include switching away and back.
export function afterAction(previous, next) {
  if (Object.hasOwn(next, 'sigilRecord')) return next.sigilRecord
  if (
    !previous?.sigilRecord ||
    previous.self.id !== next.self.id ||
    next.self.rev < previous.self.rev
  )
    return
  const continuous =
    next.self.rev <= previous.self.rev + 1 && previous.self.sigil === next.self.sigil
  return {
    choice: continuous ? reviewedChoice(next.self, previous.sigilRecord) : null,
    moments: previous.sigilRecord.moments,
  }
}

function effect(m) {
  if (m.sigil === 'ember' && m.action === 'strike' && positive(m.damage))
    return m.damage + ' damage' + (m.finished ? ' · Finisher' : '')
  if (m.sigil === 'stone' && positive(m.counter)) return 'Counter −' + m.counter + ' HP'
  if (m.sigil === 'bloom' && m.action === 'rest' && positive(m.heal)) return m.heal + ' HP restored'
}

// Keep the seat from the accepted turn. A later party change cannot tell
// us who acted then, or which chat (if any) chose the action.
export function observedTurns(self, record) {
  if (!Array.isArray(record?.moments)) return []
  const rows = []
  for (const m of record.moments.slice(-3).reverse()) {
    if (
      !positive(m?.rev) ||
      m.rev > self.rev ||
      !sigils.includes(m.sigil) ||
      !actions.includes(m.action) ||
      !Number.isSafeInteger(m.hp) ||
      m.hp < 0 ||
      typeof m.seat !== 'string' ||
      !(m.foe === null || (typeof m.foe === 'string' && m.foe))
    )
      continue
    const result = effect(m)
    if (result)
      rows.push({
        rev: m.rev,
        sigil: m.sigil,
        action: cap(m.action),
        seat: m.seat,
        foe: m.foe ? cap(m.foe) : 'Field',
        effect: result,
        hp: m.hp ? m.hp + ' HP left' : 'Fell',
      })
  }
  return rows
}

export function reviewBasis(state) {
  const order = sigilOrder(state)
  if (!order) return null
  const { self, sigilRecord, party } = state
  return JSON.stringify([
    order,
    self.level,
    party?.map((p, i) => [i ? p.name : null, p.role, Boolean(p.controlled)]),
    reviewedChoice(self, sigilRecord),
    observedTurns(self, sigilRecord),
  ])
}
