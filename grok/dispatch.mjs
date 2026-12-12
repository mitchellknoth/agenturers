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

export function prepareParty(root, leader, group, copy) {
  root.id = 'dispatch'
  const members = [leader, ...group]
  members.forEach((member, index) => {
    const line = row(
      member,
      member.label || member.name,
      [index ? 'Companion' : 'Captain', member.label && member.name, member.role]
        .filter(Boolean)
        .join(' · '),
    )
    const prompt = muster(member, index ? null : group)
    line.append(button('Copy draft', () => copy(prompt, member.label || member.name)))
    root.append(line)
  })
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
  let member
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
    assign.disabled = !id
    input.setAttribute('aria-invalid', String(!!input.value && !id))
    info.textContent = !input.value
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
}
