import { portrait } from './company.mjs'
import { skillName } from './party.mjs'
import { watchfireChoice, watchfireMove } from './watchfire-choice.mjs'
import './watchfire.css'

const symbols = {
  flare: `<path fill="currentColor" d="M36 8C35 22 17 25 17 42a18 18 0 0 0 12 17C18 46 31 39 34 30c1 8 8 11 6 17 4-3 7-9 6-14 6 8 6 17-3 26 19-8 16-26 5-37 1 7-2 12-5 14C45 21 38 20 36 8"/><path fill="#fff1bb" d="M34 43c0 6-12 13 1 20 8-4 8-11-1-20"/><path d="m18 13 4 9m36 12 6-6M10 41l-4-6m43-21 3-6"/> `,
  shelter: `<path fill="currentColor" fill-opacity=".13" d="M36 10Q48 22 60 22Q60 48 36 63Q12 48 12 22Q24 22 36 10Z"/><path fill="currentColor" d="M36 17Q22 26 17 26q4 21 18 30l-5-12-6-15 12-6 12 6-6 15-5 12q14-9 18-30-5 0-19-9"/><path fill="#e1fff8" d="m36 25 2 8 7 2-7 2-2 9-2-9-7-2 7-2Z"/><path d="m4 26 3 12 6 9m55-21-3 12-6 9M36 2v5"/> `,
}
function emblem(key) {
  const art = document.createElement('span')
  art.className = 'wf-seal'
  art.setAttribute('aria-hidden', 'true')
  // Only fixed path data. The party names below are always text nodes.
  art.innerHTML = `<svg viewBox="0 0 72 72" fill="none" stroke="currentColor" stroke-width="1.15"><path opacity=".38" d="M10 23 36 2l26 21M10 49l26 21 26-21"/>${symbols[key]}</svg>`
  return art
}
function node(tag, text = '') {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}
function button() {
  const b = node('button')
  b.type = 'button'
  b.onkeydown = (e) => {
    if (e.repeat && ['Enter', ' '].includes(e.key)) e.preventDefault()
  }
  return b
}

// Opening and choosing are read-only. The last explicit action rechecks the
// original decision against a second private inspection and the active tab.
export function watchfirePanel(root, choice, { active, inspect, commit, protect }) {
  const { name, learned, signal, next, setup, hp } = choice
  const box = node('section')
  box.className = 'watchfire'
  const identity = node('div')
  identity.className = 'wf-pilot'
  identity.append(
    portrait({ name }),
    node('strong', name),
    node('span', signal ? 'Charged Guard' : 'Personal lesson'),
  )
  box.append(identity)
  const effects = {
    flare: 'Mark the guardian for 8 seconds. All hunters can hit harder.',
    shelter: 'Give the next pilot Cover. Strike or Mark takes up to 6 less counter damage.',
  }
  const pair = node('div')
  pair.className = 'wf-pair'
  const confirm = button()
  confirm.id = 'wfConfirm'
  confirm.className = 'gold'
  const status = node('p')
  status.className = 'wf-status'
  status.setAttribute('role', 'status')
  let selected = signal ? learned : null,
    checking = false,
    stale = false,
    busy = false
  const equal = (s) => JSON.stringify(watchfireChoice(s)) === JSON.stringify(choice)
  const locked = () => busy || checking || stale || !active()
  const refresh = () => {
    const act = watchfireMove(choice, selected)
    for (const b of pair.querySelectorAll('button')) {
      const key = b.dataset.lesson
      b.setAttribute('aria-pressed', String(selected === key))
      b.setAttribute('aria-disabled', String(locked() || key === learned))
    }
    const label = signal
      ? 'Guard with ' + skillName(learned) + ' · −' + signal.cost + ' HP'
      : !selected
        ? learned
          ? 'Choose to switch'
          : 'Choose a lesson'
        : (learned ? 'Switch to ' : 'Learn ') + skillName(selected)
    if (confirm.textContent !== label) confirm.textContent = label
    confirm.setAttribute('aria-disabled', String(locked() || !act))
    const info = stale
      ? 'This choice changed. Close and reopen Party.'
      : checking
        ? 'Checking the current turn…'
        : busy
          ? 'Recovering…'
          : signal
            ? hp + ' → ' + (hp - signal.cost) + ' HP · ' + next + ' next'
            : selected && learned
              ? 'Replaces ' + skillName(learned) + ' and ends old expedition plans.'
              : 'Switch freely in town. Training ends old expedition plans.'
    if (status.textContent !== info) status.textContent = info
  }
  if (!signal)
    box.append(
      node(
        'p',
        'Signal when guarding a charged guardian attack, even as a guest. Other hunters see your signal.',
      ),
    )
  for (const key of signal ? [learned] : ['flare', 'shelter']) {
    const tile = signal ? node('div') : button()
    tile.className = 'wf-lesson'
    tile.dataset.lesson = key
    tile.append(
      emblem(key),
      node('strong', skillName(key) + (key === learned && !signal ? ' · Learned' : '')),
      node('span', effects[key]),
    )
    if (!signal)
      tile.onclick = () => {
        if (locked() || key === learned) return
        selected = key
        refresh()
      }
    pair.append(tile)
  }
  box.append(pair)
  if (signal)
    box.append(
      node(
        'p',
        'Reveals your signal. ' +
          (setup ? 'Uses your ' + skillName(setup) + ' setup. ' : '') +
          'Guard deals no damage.',
      ),
    )
  box.append(status, confirm)
  root.append(box)
  function invalidate() {
    if (!active()) return
    stale = true
    refresh()
    status.tabIndex = -1
    status.focus()
  }
  confirm.onclick = async (event) => {
    const move = watchfireMove(choice, selected)
    if (locked() || !move) return
    checking = true
    refresh()
    let state
    try {
      state = await inspect()
    } catch {
      invalidate()
      return
    }
    if (!active()) return
    if (stale || busy || !equal(state) || !state.tactics.legalActions.includes(move.action)) {
      invalidate()
      return
    }
    protect(event)
    commit(move)
  }
  refresh()
  return (current, blocked) => {
    busy = blocked
    if (!stale && !equal(current)) invalidate()
    else refresh()
  }
}
