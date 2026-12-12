import { pilots } from './pilots.mjs'
import './party.css'

export function portrait(member) {
  const i = pilots.findIndex((p) => p.name === member.name)
  const face = document.createElement('span')
  face.className = 'face'
  face.setAttribute('aria-hidden', 'true')
  if (i < 0) face.textContent = member.name.slice(0, 1)
  else
    face.style.backgroundPosition = ((i % 4) * 100) / 3 + '% ' + (Math.floor(i / 4) * 100) / 3 + '%'
  return face
}

export function paintCompany(el, group, slot) {
  const key = JSON.stringify([group.map((p) => [p.name, !!p.controlled]), slot])
  if (el.dataset.party === key) return
  el.dataset.party = key
  el.replaceChildren()
  const title = document.createElement('strong')
  title.textContent = 'Party ' + group.length + '/4'
  el.append(title)
  group.forEach((member, i) => {
    const face = portrait(member)
    face.classList.toggle('acting', i === slot)
    face.classList.toggle('assigned', !!member.controlled)
    face.title = (member.label || member.name) + (member.controlled ? ' · Bot assigned' : '')
    el.append(face)
  })
  el.setAttribute(
    'aria-label',
    title.textContent +
      ' · ' +
      group.map((p) => (p.label || p.name) + (p.controlled ? ' · Bot assigned' : '')).join(', '),
  )
}

// Keep focus on a seat as it changes. The sequence number is the actual
// server turn order, so a remove/add moves that companion to the end.
export function partyEditor(root, roster, group, save) {
  const [leader, ...bench] = group
  const grid = document.createElement('div')
  grid.id = 'seats'
  const order = document.createElement('p')
  order.id = 'order'
  const submit = document.createElement('button')
  submit.className = 'gold'
  submit.id = 'saveParty'
  const rows = []
  const candidates = save
    ? [...new Map([...group, ...roster].map((p) => [p.name, p])).values()]
    : group
  function paint() {
    const team = [leader, ...bench]
    submit.dataset.dirty = String(
      team.map((m) => m.name).some((name, i) => name !== group[i]?.name) ||
        team.length !== group.length,
    )
    order.textContent = team.map((m) => m.label || m.name).join('  →  ')
    submit.textContent = 'Confirm party · ' + team.length + '/4'
    for (const { member, row, number } of rows) {
      const index = team.findIndex((p) => p.name === member.name)
      row.setAttribute('aria-pressed', String(index >= 0))
      number.textContent = index < 0 ? '+' : index === 0 ? '◆' : String(index + 1)
      row.disabled = !save || index === 0 || (index < 0 && team.length === 4)
    }
  }
  for (const member of candidates) {
    const row = document.createElement('button'),
      name = document.createElement('span'),
      role = document.createElement('em'),
      number = document.createElement('b')
    row.dataset.pilot = member.name
    name.textContent = member.label || member.name
    role.textContent = (member.label ? member.name + ' · ' : '') + member.role
    name.append(role)
    row.append(portrait(member), name, number)
    row.onclick = () => {
      const i = bench.findIndex((m) => m.name === member.name)
      if (i >= 0) bench.splice(i, 1)
      else if (bench.length < 3) bench.push(member)
      paint()
    }
    rows.push({ member, row, number })
    grid.append(row)
  }
  root.append(order, grid)
  if (save) {
    submit.onclick = () => {
      if (group.some((m) => m.controlled) && submit.dataset.dirty !== 'true')
        root.closest('dialog').close()
      else save(bench.map((p) => p.name))
    }
    root.append(submit)
  }
  paint()
}
