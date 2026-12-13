import { betweenTurns, byline, decisionBy } from './decisions.mjs'
import { portrait } from './company.mjs'
import { place } from './land.mjs'
import { encounterName } from './regions.mjs'
import './journal.css'

function label(tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}

// Build this once from the same frozen recording as the playhead. Never use
// the live lineup, which can already have new pilots, links, levels or skills.
export function fieldJournal({ self, replay }, shots, jump) {
  const panel = document.getElementById('journal')
  const list = document.getElementById('journalSteps')
  const first = replay[0].before
  document.getElementById('journalLevels').textContent =
    'Captain · Lv ' + first.level + (self.level !== first.level ? ' → ' + self.level : '') +
    ' · ' + first.xp + ' → ' + self.xp + ' XP'
  list.replaceChildren()
  const steps = replay.map((entry, i) => {
    const { action, after, member, battle } = entry
    const foe = entry.foe ?? entry.response?.foe
    const name = member?.name ?? self.name
    const site = foe?.name ?? (battle ? encounterName(battle.target) : place(after.x, after.z))
    const row = document.createElement('button')
    row.type = 'button'
    row.dataset.command = decisionBy(entry) ?? ''
    const body = document.createElement('span')
    const who = label('bdi', name)
    const title = document.createElement('strong')
    title.append(who, ' · ' + site)
    // The name and turn number are already in the header. Keep outcome,
    // setup and costs from the replay captions instead of recomputing damage.
    const description = action === 'engage' ? 'Engage' + (entry.opener ? ' · ' + entry.opener + ' opens' : '') :
      shots[i].details
    body.append(title, label('span', description))
    const via = byline(entry)
    const setup = ['party', 'assign', 'train'].includes(action)
    const order = via || (setup ? '' : 'Source unrecorded')
    if (order) body.append(label('em', order + (entry.turn ? ' · Turn ' + entry.turn : '')))
    row.append(label('i', String(i + 1).padStart(2, '0')), portrait(member ?? self), body)
    if (after.level > entry.before.level && name === self.name) row.classList.add('promotion')
    row.onclick = () => {
      if (!panel.open) return
      panel.close()
      jump(i)
    }
    list.append(row)
    const gap = betweenTurns(after, replay[i + 1]?.before ?? self)
    if (gap) list.append(label('p', gap))
    return row
  })
  return (position) => {
    for (const [i, row] of steps.entries()) {
      if (position === i) row.setAttribute('aria-current', 'step')
      else row.removeAttribute('aria-current')
    }
    panel.showModal()
    const chosen = steps[position]
    chosen.focus({ preventScroll: true })
    chosen.scrollIntoView({ block: 'center' })
  }
}
