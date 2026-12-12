import './survey.css'

export function atLodge(s) {
  return s?.town === "Wayfarer's Rest" && s.self.hp > 0 && !s.battle && Boolean(s.party)
}

function sameParty(a, b) {
  return atLodge(b) && a.self.id === b.self.id && a.self.rev === b.self.rev &&
    JSON.stringify(a.party) === JSON.stringify(b.party)
}

// Confirmation is tied to what the player saw. Reinspection can offer a new
// comparison, but never substitutes a new waypoint into the original click.
export async function surveyPanel(root, opened, { current, inspect, move }) {
  const active = () => root.isConnected && root.closest('dialog')?.open
  const show = text => { root.textContent = text }
  show('Reading the trails…')
  let state
  try { state = await inspect(opened.self.id) }
  catch { if (active()) show('Inspection failed. Reopen the lodge to survey again.'); return }
  if (!active()) return
  if (!sameParty(opened, state) || !sameParty(opened, current()) || !state.tactics.survey) {
    show('The party or location changed. Reopen the lodge for a fresh survey.')
    return
  }
  root.className = 'survey-lodge'
  root.replaceChildren()
  const label = document.createElement('label')
  label.textContent = 'Hunt destination'
  const select = document.createElement('select')
  for (const h of state.hunts) select.add(new Option(h.region + ' · ' + h.name, h.id))
  select.value = state.hunts.find(h => h.region === 'Blackfen').id
  label.append(select)
  const routes = document.createElement('div')
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  status.tabIndex = -1
  root.append(status, label, routes)
  let busy = false
  function draw() {
    routes.replaceChildren()
    const survey = state.tactics.survey.find(s => s.id === select.value)
    for (const [key, title] of [['direct', 'Direct'], ['detour', 'Detour']]) {
      const route = survey[key]
      const box = document.createElement('section')
      const heading = document.createElement('h3')
      heading.textContent = title + ' · ' + route.moves + ' moves'
      const info = document.createElement('p')
      const foe = state.enemies.find(e => e.id === route.contact?.id)
      info.textContent = (route.via ? 'Via (' + route.via.x + ', ' + route.via.z + '). ' : '') +
        (foe ? 'Likely contact on move ' + route.contact.move + ' · ' + foe.name :
          route.beyondSight ? 'No contact seen before the sight limit. Farther road unknown.' : 'No contact seen on this route.')
      const step = document.createElement('p')
      step.textContent = 'Next waypoint (' + route.next.x.toFixed(1) + ', ' + route.next.z.toFixed(1) + ')'
      const button = document.createElement('button')
      button.textContent = 'Take one ' + key + ' step'
      button.onclick = async () => {
        if (busy || !active()) return
        busy = true
        select.disabled = true
        for (const b of routes.querySelectorAll('button')) b.disabled = true
        try {
          const fresh = await inspect(opened.self.id)
          if (!active()) return
          if (!sameParty(opened, fresh) || !sameParty(opened, current()) || !fresh.tactics.survey) {
            show('The party or location changed. Reopen the lodge for a fresh survey.')
            return
          }
          const latest = fresh.tactics.survey.find(s => s.id === survey.id)
          const changed = ['direct', 'detour'].filter(k => JSON.stringify(latest[k]) !== JSON.stringify(survey[k]))
          if (changed.length || !fresh.tactics.legalActions.includes('move')) {
            state = fresh
            const reason = changed.length === 2 ? 'Both routes changed.'
              : changed.length ? 'The ' + changed[0] + ' route changed.' : 'The party is recovering.'
            status.textContent = reason + ' No move spent.'
            label.hidden = true
            const review = document.createElement('button')
            review.textContent = 'Review routes to ' + fresh.hunts.find(h => h.id === survey.id).region
            review.onclick = () => {
              label.hidden = false
              status.textContent = ''
              draw()
              select.focus()
            }
            routes.replaceChildren(review)
            status.focus()
            status.scrollIntoView({ block: 'center', behavior: 'instant' })
            return
          }
          move(opened.self.id, opened.self.rev, latest[key].next)
        } catch {
          if (active()) show('Inspection failed. Reopen the lodge to survey again.')
        } finally {
          busy = false
          select.disabled = false
        }
      }
      box.append(heading, info, step, button)
      routes.append(box)
    }
  }
  select.onchange = () => { status.textContent = ''; draw() }
  draw()
}
