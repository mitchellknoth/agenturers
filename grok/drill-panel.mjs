import { drillDraft, drillSeat, sameDrillBasis } from './drill.mjs'
import { portrait } from './company.mjs'
import { skillName } from './party.mjs'
import './drill.css'

// A visit pins one preview. Refreshes can end the visit but never replace
// the displayed numbers or the basis a captain is about to confirm.
export function drillPanel(root, opened, { drill, copy, train, close }) {
  let goal = 'protect', timing = 'late', stopped = false, busy = false
  const seat = drill?.seat ?? drillSeat(opened)
  const partner = opened.party[seat]
  const learned = opened.tactics.training?.Ironwright
  root.className = 'drill'
  root.innerHTML = `
    <p class="practice">Practice · no rewards · two turns</p>
    <div class="drill-pair"><div><strong>Ironwright</strong><span>First turn</span></div>
      <b aria-hidden="true">→</b><div><strong></strong><span>Next strike</span></div></div>
    <p>Ivory Castellan · 26/80 HP. Ironwright faces an ordinary counter. Crownfall follows if the next Strike leaves the foe standing.</p>
    <p class="drill-start"></p>
    <fieldset class="goal"><legend>Choose your priority</legend>
      <button data-goal="protect">Protect the party</button><button data-goal="press">Press for a finish</button></fieldset>
    <p class="priority"></p>
    <section class="projection">
      <fieldset><legend>Timing of the next Strike</legend>
        <button data-time="early">Mark active · 7,999 ms</button><button data-time="late">Mark expired · 8,000 ms</button></fieldset>
      <table><caption>Remaining after practice</caption><thead><tr><th>Lesson</th><th>Party HP</th><th>Foe HP</th></tr></thead>
        <tbody><tr><th scope="row">Cover<small>Guard → Strike</small></th><td></td><td></td></tr>
        <tr><th scope="row">Challenge<small>Mark → Strike</small></th><td></td><td></td></tr></tbody></table>
    </section>
    <p class="verdict" role="status"></p>
    <label class="replace"><input type="checkbox"> Replace Ironwright’s lesson for this visit</label>
    <button class="gold" data-confirm></button><button data-close>Leave rehearsal</button>`
  const [first, second] = root.querySelectorAll('.drill-pair div')
  first.prepend(portrait({ name: 'Ironwright' }))
  second.prepend(portrait(partner))
  second.querySelector('strong').textContent = partner.name
  const start = root.querySelector('.drill-start')
  start.hidden = !drill
  if (drill) {
    start.textContent = 'Starting party · ' + drill.basis.hp + ' HP · Level ' + drill.basis.level +
      (drill.basis.sigil ? ' · ' + skillName(drill.basis.sigil) : '')
    const partnerSkill = opened.tactics.training[partner.name]
    if (partnerSkill) second.querySelector('span:not(.face)').textContent = 'Next strike · ' + skillName(partnerSkill)
  }
  const choose = root.querySelectorAll('[data-goal]')
  const times = root.querySelectorAll('[data-time]')
  const replace = root.querySelector('input')
  const confirm = root.querySelector('[data-confirm]')
  const verdict = root.querySelector('.verdict')
  const recommendation = () => drill?.recommend[goal]
  root.querySelector('.projection').hidden = !drill
  for (const button of choose) button.onclick = () => {
    goal = button.dataset.goal
    replace.checked = false
    paint()
  }
  for (const button of times) button.onclick = () => { timing = button.dataset.time; paint() }
  replace.onchange = paint
  const leave = root.querySelector('[data-close]')
  leave.textContent = drill ? 'Leave without training' : 'Close draft'
  leave.onclick = close
  confirm.onclick = () => {
    if (confirm.disabled || stopped) return
    if (!drill) {
      const text = drillDraft(opened.self, goal, replace.checked)
      if (text) copy(text, 'captain')
    } else if (recommendation() && recommendation() !== learned && (!learned || replace.checked)) {
      stopped = true
      confirm.disabled = true
      train(recommendation(), drill.basis)
    }
  }
  function paint() {
    for (const b of choose) b.setAttribute('aria-pressed', String(b.dataset.goal === goal))
    for (const b of times) b.setAttribute('aria-pressed', String(b.dataset.time === timing))
    root.querySelector('.priority').textContent = goal === 'protect'
      ? 'Survive both timings and lose at most 10 HP in either.'
      : 'Favor a finish and survive both timings.'
    const skill = recommendation()
    if (drill) {
      const rows = root.querySelectorAll('tbody tr')
      for (const [i, path] of ['cover', 'challenge'].entries()) {
        const [hp, foe] = drill[path][timing]
        rows[i].cells[1].textContent = hp
        rows[i].cells[2].textContent = foe
      }
    }
    const message = stopped ? 'The party changed. Leave and reopen the rehearsal.' : !drill
      ? 'The captain compares the outcomes privately and asks you to confirm the exact lesson in the original Bot chat.'
      : !skill ? 'Neither lesson meets this priority across both timings.'
        : skill === learned ? 'Keep ' + skillName(skill) + '. Ironwright already knows the recommended lesson.'
          : 'Recommended across both timings: ' + skillName(skill) + '.'
    if (verdict.textContent !== message) verdict.textContent = message
    root.querySelector('.replace').hidden = drill && (!learned || !skill || skill === learned)
    confirm.textContent = !drill ? 'Copy captain preparation draft' : skill
      ? 'Confirm ' + skillName(skill) : 'No lesson available'
    confirm.disabled = stopped || busy || (drill && (!skill || skill === learned || (learned && !replace.checked)))
  }
  paint()
  return (state, recovering, activeRun) => {
    const valid = !activeRun && drillSeat(state) === seat && (drill
      ? sameDrillBasis(drill.basis, state.self)
      : state.self.id === opened.self.id && state.self.rev === opened.self.rev)
    if (!valid) stopped = true
    busy = Boolean(drill && (recovering || !state.actions.includes('train')))
    paint()
  }
}
