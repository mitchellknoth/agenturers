import { copyText } from './clipboard.mjs'
import { portrait } from './company.mjs'
import { xpReport } from './orders.mjs'
import './experience.css'

function part(tag, className, text) {
  const el = document.createElement(tag)
  el.className = className
  if (text !== undefined) el.textContent = text
  return el
}

function report(root, draft, hero) {
  const copy = part('button', 'gold', 'Copy XP question')
  const status = part('span', 'xp-answer')
  status.setAttribute('role', 'status')
  const manual = part('textarea', 'xp-manual')
  manual.hidden = manual.readOnly = true
  manual.rows = 4
  manual.setAttribute('aria-label', 'Copy XP question manually')
  const active = () => root.isConnected && root.closest('dialog')?.open
  let pending = false
  copy.onclick = async () => {
    if (pending || !active()) return
    pending = true
    copy.setAttribute('aria-disabled', 'true')
    status.textContent = ''
    manual.hidden = true
    manual.value = ''
    try {
      if ((await copyText(draft, active)) && active())
        status.textContent = 'Copied for ' + hero + '’s original chat.'
    } catch {
      if (!active()) return
      status.textContent = 'Clipboard unavailable. Copy the selected question.'
      manual.value = draft
      manual.hidden = false
      manual.focus()
      manual.select()
      manual.scrollTop = 0
      manual.scrollIntoView({ block: 'nearest' })
    } finally {
      pending = false
      copy.removeAttribute('aria-disabled')
    }
  }
  root.append(copy, status, manual)
}

// Public watches can show XP and kills, never a guest's private payment ledger.
// A guest may earn XP while its revision and its kill count stay unchanged.
export function showExperience(host, hero, watching) {
  const root = part('section', 'hero-record')
  const line = part('div', 'xp-identity')
  const name = part('strong', 'xp-name', hero.name)
  const badge = part('span', 'xp-rank')
  const identity = part('div', 'xp-pilot')
  identity.append(name, badge)
  line.append(portrait(hero), identity)
  const stats = part('dl', 'xp-totals')
  function stat(label) {
    const value = part('dd', '')
    const cell = part('div', '')
    cell.append(part('dt', '', label), value)
    stats.append(cell)
    return value
  }
  const xp = stat('Total XP'),
    wins = stat('Enemies slain')
  stats.setAttribute('aria-live', 'polite')
  const next = part('div', 'xp-next')
  const remaining = part('span', '')
  const track = part('div', 'xp-track')
  const fill = part('i', '')
  track.setAttribute('aria-hidden', 'true')
  track.append(fill)
  next.append(remaining, track)
  const summary = part('div', 'xp-summary')
  summary.append(line, stats, next)
  const earnings = part('div', 'xp-history')
  earnings.append(part('h3', '', 'Companion XP'))
  root.append(summary, earnings)
  host.append(root)
  const list = part('ol', 'xp-awards')
  list.setAttribute('aria-live', 'polite')
  if (watching) {
    const draft = xpReport(hero)
    earnings.append(
      part(
        'p',
        '',
        draft
          ? 'Assist history is private. Paste the question into ' +
              hero.name +
              '’s original Bot chat. Sending uses Grok credits.'
          : 'Assist history is private. Companions can earn XP without a kill on their own save.',
      ),
    )
    if (draft) report(earnings, draft, hero.name)
  } else {
    earnings.append(
      list,
      part(
        'p',
        'xp-note',
        'Your total includes assists. The latest four appear here, sometimes after your turn.',
      ),
    )
  }
  let previous
  return ({ self, tactics, assistsPending }) => {
    if (self.id !== hero.id || self.name !== hero.name || self.role !== hero.role) {
      root.closest('dialog')?.close()
      return
    }
    const assists = watching ? undefined : tactics?.assists
    const key = JSON.stringify([self.xp, self.level, self.kills, assists, assistsPending])
    if (previous === key) return
    previous = key
    xp.textContent = self.xp
    wins.textContent = self.kills
    badge.textContent = 'Level ' + self.level + ' · ' + self.role
    const left = 50 - (self.xp % 50)
    remaining.textContent = left + ' XP to level ' + (self.level + 1)
    fill.style.width = (50 - left) * 2 + '%'
    if (watching) return
    list.replaceChildren()
    for (const entry of assists?.slice(0, 4) ?? []) {
      const row = part('li', '')
      const text = part('div', '')
      const move = entry.action ? entry.action[0].toUpperCase() + entry.action.slice(1) + ' · ' : ''
      text.append(part('strong', '', entry.foe), part('span', '', move + entry.total + ' XP total'))
      row.append(text, part('em', '', '+' + entry.earned + ' XP'))
      list.append(row)
    }
    if (!list.childElementCount)
      list.append(
        part(
          'li',
          'xp-empty',
          assistsPending ? 'Checking your save…' : 'No recent assists to show.',
        ),
      )
  }
}
