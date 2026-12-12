import { copyText } from './clipboard.mjs'
import { observedTurns, reviewedChoice, reviewBasis } from './sigil-history.mjs'
import { sigilOrder } from './orders.mjs'

function part(tag, label, className) {
  const el = document.createElement(tag)
  if (label) el.textContent = label
  if (className) el.className = className
  return el
}

function cell(top, bottom) {
  const node = part('span', top)
  node.append(part('span', bottom, 'sigilDetail'))
  return node
}

function reviewControl(root, inspect) {
  const section = part('div', null, 'sigilReview')
  const button = part('button', 'All chats stopped · Copy sigil review', 'gold')
  button.id = 'copySigil'
  const note = part(
    'span',
    'Ask your Bot to keep or switch once, then stop. Sending the draft in the original chat uses Grok credits.',
    'sigilDetail',
  )
  const status = part('div')
  status.tabIndex = -1
  status.setAttribute('role', 'status')
  const manual = part('textarea')
  manual.id = 'manualSigil'
  manual.hidden = manual.readOnly = true
  manual.rows = 4
  manual.setAttribute('aria-label', 'Copy sigil review manually')
  section.hidden = true
  section.append(note, button, status, manual)
  root.append(section)

  let basis,
    pending = false,
    stale = false
  const active = () => section.isConnected && section.closest('dialog')?.open
  const retire = (message) => {
    const focused = section.contains(document.activeElement)
    stale = true
    button.disabled = true
    manual.value = ''
    manual.hidden = true
    status.textContent = message
    if (focused) status.focus()
  }
  button.onclick = async () => {
    if (!basis || pending || stale || !active()) return
    pending = true
    button.setAttribute('aria-disabled', 'true')
    status.textContent = 'Checking this save…'
    let data
    try {
      data = await inspect()
    } catch {
      if (active() && !stale) retire('Could not check the save. Reopen sigils before copying.')
      return
    }
    if (!active() || stale) return
    if (!data || reviewBasis(data) !== basis) {
      retire('The party changed. Reopen sigils to review it.')
      return
    }
    const draft = sigilOrder(data)
    status.textContent = 'Copying draft…'
    try {
      if (!(await copyText(draft, () => active() && !stale))) return
      if (active() && !stale) {
        status.textContent = 'Copied for the original chat. Send once.'
        status.focus()
      }
    } catch {
      if (!active() || stale) return
      status.textContent = 'Copy this draft manually. Send once.'
      manual.value = draft
      manual.hidden = false
      manual.focus()
      manual.select()
      manual.scrollTop = 0
    }
  }

  return (state, expedition) => {
    if (stale) return
    const next = expedition ? null : reviewBasis(state)
    if (basis && basis !== next) {
      retire('The party changed. Discard any earlier draft and reopen sigils.')
    } else if (!basis && next) {
      basis = next
      section.hidden = false
    }
  }
}

export function sigilHistory(container, inspect, title) {
  const root = part('section')
  root.id = 'sigilHistory'
  const heading = part('h3', 'Recorded turns')
  const when = part('div', null, 'sigilDate')
  const list = part('ol')
  const empty = part('div', 'No example recorded yet.', 'sigilEmpty')
  root.append(heading, when, list, empty)
  container.append(root)
  const check = inspect && reviewControl(root, inspect)
  let last
  return (state, expedition) => {
    const { self, sigilRecord } = state
    const choice = reviewedChoice(self, sigilRecord)
    const rows = observedTurns(self, sigilRecord)
    root.hidden = !self.sigil && !rows.length
    check?.(state, expedition)
    if (root.hidden) return
    const key = JSON.stringify([choice, rows])
    if (last === key) return
    last = key
    when.textContent = choice
      ? 'Attuned at level ' + choice.level + ' · #' + choice.rev
      : 'Attunement date unknown'
    empty.hidden = !!rows.length
    list.hidden = !rows.length
    list.replaceChildren(
      ...rows.map((r) => {
        const entry = part('li')
        entry.dataset.sigil = r.sigil
        entry.append(
          cell(title(r.sigil), '#' + r.rev),
          cell(r.foe, r.seat + ' · ' + r.action),
          cell(r.effect, r.hp),
        )
        return entry
      }),
    )
  }
}
