import { linkBasis, publicLinks, setupOrder } from './party-links.mjs'
import { chooseSeatGoal, linkedTurns, seatAdvice } from './expedition.mjs'
import { copyText } from './clipboard.mjs'
import { portrait } from './company.mjs'
import { assignment, controllerId, muster } from './orders.mjs'
import './dispatch.css'

function row(member, title, hint) {
  const line = document.createElement('div')
  line.className = 'messenger'
  const heading = document.createElement('strong')
  heading.textContent = title
  const detail = document.createElement('span')
  detail.className = 'handler'
  detail.textContent = hint
  heading.append(detail)
  line.append(portrait(member), heading)
  return line
}

function button(label, click) {
  const control = document.createElement('button')
  control.textContent = label
  control.onclick = click
  return control
}

function draftOutput() {
  const message = document.createElement('p')
  message.id = 'draftStatus'
  message.setAttribute('role', 'status')
  const manual = document.createElement('textarea')
  manual.hidden = true
  manual.readOnly = true
  manual.rows = 4
  manual.setAttribute('aria-label', 'Copy draft manually')
  manual.setAttribute('aria-describedby', message.id)
  function clear() {
    message.textContent = ''
    manual.hidden = true
    manual.value = ''
  }
  function show(text, name) {
    message.textContent = 'Clipboard unavailable. Copy the selected draft for ' + name + '.'
    manual.value = text
    manual.hidden = false
    manual.focus()
    manual.select()
    manual.scrollTop = 0
    manual.scrollIntoView({ block: 'center' })
  }
  return { message, manual, clear, show }
}

export function prepareParty(root, leader, group) {
  root.id = 'dispatch'
  const output = draftOutput()
  let pending = 0, last
  const members = [leader, ...group]
  members.forEach((member, index) => {
    const title = member.label || member.name
    const name = member.label && member.label !== member.name ? title + ' (' + member.name + ')' : title
    const line = row(
      member,
      title,
      [index ? 'Companion' : 'Captain', member.label && member.name, member.role]
        .filter(Boolean)
        .join(' · '),
    )
    const prompt = muster(member, index ? null : group)
    const copy = button('Copy draft', async () => {
      // A late OS reply must never label a newer Bot's draft or reopen its predecessor.
      const request = ++pending
      const active = () => request === pending && root.isConnected && root.closest('dialog')?.open
      output.clear()
      if (last) last.textContent = 'Copy draft'
      try {
        if (!(await copyText(prompt, active)) || !active()) return
        last = copy
        copy.textContent = 'Copied'
        output.message.textContent = 'Draft copied for ' + name + '. Paste it in that Bot’s original chat.'
      } catch {
        if (active()) output.show(prompt, name)
      }
    })
    copy.disabled = !prompt
    copy.setAttribute('aria-label', 'Copy draft for ' + name)
    line.append(copy)
    root.append(line)
  })
  root.append(output.message, output.manual)
}

export function assignPanel(root, state, save, copy) {
  root.id = 'dispatch'
  const { self, party } = state
  const members = party.slice(1)
  const choices = document.createElement('div')
  choices.id = 'delegates'
  const form = document.createElement('section')
  form.innerHTML = `
    <label for="watchId"></label>
    <input id="watchId" type="text" autocomplete="off" spellcheck="false" autocapitalize="none"
      aria-describedby="linkHelp" placeholder="Watch link or public hero ID">
    <p role="status" id="linkHelp"></p>`
  const input = form.querySelector('input')
  const info = form.querySelector('p')
  let member,
    recovering = false
  function value() {
    const id = controllerId(input.value, location.origin)
    return id === self.id ? null : id
  }
  function submit(id) {
    const draft = assignment(state, member, id)
    if (!draft) return
    if (save) save(member.name, id)
    else copy(draft, 'Captain')
  }
  const assign = button(save ? 'Assign Bot' : 'Copy assignment for captain', () => {
    const id = value()
    if (id) submit(id)
  })
  assign.className = 'gold'
  const clear = button(save ? 'Return to captain' : 'Copy removal for captain', () => submit(null))
  form.append(assign, clear)
  function validate() {
    const id = value()
    assign.disabled = recovering || !id
    clear.disabled = recovering
    input.setAttribute('aria-invalid', String(!!input.value && !id))
    info.textContent = recovering
      ? 'Recovering… You can still select a Bot and check its link.'
      : !input.value
        ? 'Use the link from this Bot’s own chat. Never paste a token.'
        : id
          ? 'Check the ID before granting battle turns · ' + id
          : 'Use another hero’s public ID or full watch link from this world.'
  }
  input.oninput = validate
  function select(m) {
    member = m
    for (const [i, child] of Array.from(choices.children).entries())
      child.setAttribute('aria-pressed', String(m === members[i]))
    form.querySelector('label').textContent = m.name + ' · ' + m.role
    input.value = ''
    clear.hidden = !m.controlled
    validate()
  }
  members.forEach((m) => {
    const choice = button('', () => select(m))
    choice.append(row(m, m.name, m.controlled ? 'Bot assigned' : 'Captain'))
    choices.append(choice)
  })
  root.append(choices, form)
  select(members[0])
  return (busy) => {
    // A spectator copies a draft without committing a turn.
    if (!save || recovering === busy) return
    recovering = busy
    validate()
  }
}

// Copying is a local action. Never infer that a recipient is running or that
// a turn was sent from clipboard success.
export function expeditionPanel(root, plan, watch, validate) {
  root.id = 'dispatch'
  const progress = document.createElement('div')
  progress.id = 'expeditionProgress'
  progress.setAttribute('role', 'status')
  progress.setAttribute('aria-atomic', 'true')
  progress.innerHTML = '<strong></strong><span></span>'
  const { message, manual, clear, show } = draftOutput()
  const rewards = document.createElement('p')
  rewards.textContent = 'Progress tracks the captain. Linked Bots can earn personal base XP for effective turns when reward places are available.'
  const seats = document.createElement('span')
  const decisions = document.createElement('span')
  const review = document.createElement('span')
  progress.append(seats, decisions, review)
  const goal = document.createElement('label')
  goal.className = 'seat-goal'
  const everySeat = document.createElement('input')
  everySeat.type = 'checkbox'
  everySeat.checked = Boolean(plan.everySeat)
  everySeat.disabled = Boolean(plan.locked)
  goal.append(everySeat, 'Try for every linked seat')
  const help = document.createElement('p')
  help.id = 'seatHelp'
  everySeat.setAttribute('aria-describedby', help.id)
  function explain() {
    help.textContent = (plan.everySeat ? seatAdvice + ' ' : '') +
      'Longer fights can cost more HP and chat usage. Each Bot chooses its own turn. No XP guaranteed.'
  }
  everySeat.onchange = () => {
    chooseSeatGoal(plan, everySeat.checked)
    explain()
  }
  explain()
  root.append(progress, goal, help, rewards)
  let checking = false, epoch = 0, wasBlocked = false
  const lines = plan.orders.map(order => {
    const { pilot, leader } = order
    const line = row(pilot, pilot.name, (leader ? 'Captain' : 'Companion') + ' · ' + pilot.role)
    if (leader && !watch) {
      const label = document.createElement('em')
      label.textContent = 'You'
      line.append(label)
    } else {
      const copy = button('Copy', async () => {
        if (checking) return
        checking = true
        everySeat.disabled = true
        clear()
        const attempt = epoch
        const active = () => attempt === epoch && !copy.disabled && root.isConnected && root.closest('dialog')?.open
        try {
          if (!await validate() || !active()) {
            if (active()) message.textContent = 'The party updated. Check the current turn and copy again.'
            return
          }
        } catch {
          if (active()) message.textContent = 'Could not verify this expedition. Try again when connected.'
          return
        } finally {
          checking = false
          if (active()) everySeat.disabled = Boolean(plan.locked)
        }
        plan.locked = true
        everySeat.disabled = true
        const { text } = order
        try {
          if (!(await copyText(text, active)) || !active()) return
          copy.textContent = 'Copied'
          message.textContent = 'Draft copied for ' + pilot.name + '. Send it in the original chat.'
        } catch {
          if (!active()) return
          show(text, pilot.name)
        }
      })
      copy.setAttribute('aria-label', 'Copy expedition for ' + pilot.name)
      line.append(copy)
    }
    root.append(line)
    return { line, name: pilot.name }
  })
  root.append(message, manual)
  return ({ end, awaiting, acting, wins, moves, xp, seats: evidence }, canReturn) => {
    const blocked = Boolean(end || awaiting)
    // Disabling Copy may synchronously move focus to the document body.
    const panel = blocked && !wasBlocked && root.closest('dialog[open]')
    const prior = panel && panel.contains(document.activeElement) ? document.activeElement : null
    const title = end || (awaiting ? 'Checking history…' : acting + ' to act')
    const details = wins + ' / 2 wins · ' + moves + ' / 24 actions · Captain +' + xp + ' XP'
    if (progress.firstChild.textContent !== title) progress.firstChild.textContent = title
    if (progress.children[1].textContent !== details) progress.children[1].textContent = details
    const summary = evidence ? 'Linked seats used · ' + evidence.used + ' of ' + evidence.total +
      (evidence.unused.length ? ' · No turn · ' + evidence.unused.join(', ') : '') : ''
    if (seats.textContent !== summary) seats.textContent = summary
    seats.hidden = !summary
    const by = linkedTurns(evidence)
    if (decisions.textContent !== by) decisions.textContent = by
    decisions.hidden = !by
    if (moves || wins || end) plan.locked = true
    everySeat.disabled = checking || Boolean(plan.locked)
    const reason = awaiting ? 'Drafts paused until the captain’s turns are verified.' :
      end === 'History incomplete' ? 'Drafts closed. Check the original chats before starting again.' : ''
    if (review.textContent !== reason) review.textContent = reason
    review.hidden = !reason
    rewards.hidden = Boolean(reason)
    goal.hidden = help.hidden = blocked
    root.classList.toggle('finished', blocked)
    wasBlocked = blocked
    if (evidence) rewards.textContent = 'The captain can cover a seat. Check personal XP in each Bot’s Hero record.'
    for (const { line, name } of lines) {
      line.classList.toggle('due', !end && acting === name)
      const copy = line.querySelector('button')
      if (copy) copy.disabled = blocked
    }
    if (blocked) {
      epoch++
      // The progress region announces the result. Retire copy instructions
      // and reveal the heading without moving focus on any live poll.
      if (end) message.removeAttribute('role')
      clear()
      if (!reason) message.textContent = canReturn ?
        'Open Party for a fresh expedition or a return to Cinderwatch.' :
        'These drafts have ended. Open Party for a new expedition.'
      if (panel?.open && panel.contains(root)) {
        panel.scrollTop = 0
        if (prior?.matches(':disabled, [hidden]') &&
            (document.activeElement === prior || document.activeElement === document.body)) {
          panel.querySelector('#close').focus({ preventScroll: true })
        }
      }
    }
  }
}

// Review uses public reads only. The original captain chat remains the sole writer.
export function linkPanel(root, state, current, read) {
  root.id = 'dispatch'
  const basis = linkBasis(state)
  const active = () => root.closest('dialog[open]') && root.isConnected
  const same = s => JSON.stringify(linkBasis(s)) === JSON.stringify(basis)
  const output = draftOutput()
  let generation = 0, expired = false
  const fields = document.createElement('section')
  const inputs = basis.free.map(m => {
    const label = document.createElement('label')
    label.textContent = m.name + ' · ' + m.role
    const input = document.createElement('input')
    input.placeholder = 'Public watch link'
    input.className = 'party-link'
    input.autocomplete = 'off'
    input.spellcheck = false
    input.autocapitalize = 'none'
    label.append(input)
    fields.append(label)
    return input
  })
  const links = () => publicLinks(basis, inputs.map(i => i.value), location.origin)
  const summary = document.createElement('section')
  summary.className = 'link-review'
  summary.tabIndex = -1
  summary.setAttribute('aria-label', 'Review party grants')
  const review = button('Review party links', async () => {
    const ids = links()
    if (!ids || expired || review.disabled) return
    const ticket = ++generation
    const valid = () => ticket === generation && active() && same(current())
    review.disabled = true
    output.message.textContent = 'Checking public watch links…'
    try {
      const guests = await Promise.all(ids.map(read))
      if (!valid()) return
      if (!guests.every(({self}, i) => self.id === ids[i] &&
          self.name === basis.free[i].name && self.role === basis.free[i].role)) {
        output.message.textContent = 'Check each link against the requested alias and role.'
        return
      }
      const fresh = await read(basis.id)
      if (!valid()) return
      if (!same(fresh)) return expire()
      const draft = setupOrder(fresh, ids)
      if (!draft) throw Error()
      output.clear()
      fields.hidden = true
      summary.hidden = false
      const title = document.createElement('strong')
      title.textContent = 'Review grants for ' + state.self.name
      const list = document.createElement('p')
      list.textContent = 'Captain · ' + basis.id + '\nKeep linked · ' + basis.linked
      ids.forEach((id, i) => { list.textContent += '\n' + basis.free[i].name + ' → ' + id })
      const edit = button('Edit links', () => {
        reset()
        inputs[0].focus()
      })
      async function stillCurrent() {
        const latest = await read(basis.id).catch(() => null)
        if (!valid()) return false
        if (!latest) {
          output.message.textContent = 'Could not check the captain. Try again.'
          return false
        }
        if (same(latest)) return true
        expire()
        return false
      }
      const copy = button('Copy party setup for captain', async () => {
        if (!valid() || copy.disabled) return
        output.clear()
        copy.disabled = true
        try {
          if (!(await stillCurrent()) || !valid()) return
          const copied = await copyText(draft, valid).catch(() => null)
          if (!valid()) return
          if (copied) {
            output.message.textContent = 'Copied. Send only in the captain’s original chat. Check links before starting Shared expedition.'
          } else if (copied === null && await stillCurrent() && valid()) {
            // A clipboard permission prompt can outlast the reviewed revision.
            output.show(draft, 'the captain')
          }
        } finally {
          if (valid()) copy.disabled = false
        }
      })
      copy.className = 'gold'
      summary.replaceChildren(title, list, edit, copy)
      summary.focus()
      summary.scrollIntoView({ block: 'center' })
    } catch {
      if (valid()) output.message.textContent = 'Could not verify the links. Check them and review again.'
    } finally {
      if (valid()) review.disabled = !links()
    }
  })
  function reset() {
    generation++
    output.clear()
    summary.replaceChildren()
    summary.hidden = true
    fields.hidden = false
    review.disabled = !links()
    if (review.disabled && inputs.every(i => i.value))
      output.message.textContent = 'Use distinct companion watch links from this world without extra data.'
  }
  function expire() {
    expired = true
    const lostFocus = root.contains(document.activeElement)
    for (const input of inputs) input.value = ''
    reset()
    fields.hidden = true
    output.message.textContent = 'Party changed. Reopen Assign Bot turns and check remaining seats.'
    if (lostFocus && active()) root.closest('dialog').querySelector('#close').focus()
  }
  fields.append(review)
  fields.oninput = reset
  root.append(fields, summary, output.message, output.manual)
  reset()
  return () => { if (!expired && !same(current())) expire() }
}
