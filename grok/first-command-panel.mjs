import { canPrepareCommand, commandDraft } from './first-command.mjs'
import { sameDrillBasis } from './drill.mjs'
import { skillName } from './party.mjs'
import './first-command.css'

// Only an owner's private look provides practice rows. Watchers open a
// separate draft form that never receives a lesson or an outcome table.
export function commandPanel(root, opened, { drill: preview, copy, train, close }) {
  const learned = opened.tactics.training?.Marshal
  let choice = null, stale = false, busy = false, scene = 'opening'
  root.className = 'drill command'
  root.innerHTML = preview ? `
    <p class="practice">Mire Lantern practice · no rewards</p>
    <div class="charge"><strong>Your charged turns through turn 12</strong><ol></ol><small></small></div>
    <fieldset class="scenes"><legend>Compare practice outcomes</legend>
      <button data-scene="opening">Open the hunt</button><button data-scene="rescue">Charged rescue</button></fieldset>
    <p class="start"></p>
    <table><caption>After each turn · party HP / foe HP</caption><thead></thead><tbody></tbody></table>
    <p class="risk"></p>
    <fieldset class="command-paths"><legend>Marshal’s lesson</legend>
      <button data-path="vanguard"><strong>Vanguard</strong><span>Strike or Mark a full-health foe for a guarded counter.</span></button>
      <button data-path="regroup"><strong>Regroup</strong><span>Rest on a charge to face an ordinary counter after healing.</span></button></fieldset>
    <p class="learned"></p>` :
    '<p>Copy a preparation request to Marshal’s original chat. The captain compares both practice scenes privately and asks you to confirm the exact lesson.</p>'
  root.insertAdjacentHTML('beforeend', `
    <label class="replace"><input type="checkbox"> Allow replacing Marshal’s learned lesson for this visit</label>
    <p class="message" role="status"></p>
    <button class="gold" data-confirm></button><button data-close></button>`)
  const $ = (selector) => root.querySelector(selector)
  const confirm = $('[data-confirm]')
  const replace = $('input')
  $('[data-close]').textContent = preview ? 'Leave without training' : 'Close draft'
  $('[data-close]').onclick = close
  if (preview) {
    const charges = preview.chargedTurns
    const strip = $('.charge ol')
    strip.setAttribute('aria-label', charges.length ? 'Charged turns: ' + charges.join(', ') : 'No charged turns for Marshal')
    for (let turn = 1; turn <= 12; turn++) {
      const tile = document.createElement('li')
      tile.textContent = turn
      tile.classList.toggle('charged', charges.includes(turn))
      strip.append(tile)
    }
    $('.charge small').textContent = (charges.length ? 'Marshal faces charges on ' + charges.join(', ') + '.' :
      'No charge reaches Marshal in these 12 turns.') + ' Marshal opens this rehearsal. Assumes a fresh, surviving foe and no outside hits.'
    $('.learned').textContent = learned ? 'Current lesson · ' + skillName(learned) : 'No lesson learned yet.'
    $('.replace').hidden = !learned
    for (const button of root.querySelectorAll('[data-scene]')) button.onclick = () => {
      scene = button.dataset.scene
      renderScene()
    }
    for (const button of root.querySelectorAll('[data-path]')) button.onclick = () => {
      choice = button.dataset.path
      replace.checked = false
      paint()
    }
    renderScene()
  }
  replace.onchange = paint
  confirm.onclick = () => {
    if (stale || confirm.disabled) return
    if (preview) {
      stale = true
      confirm.disabled = true
      train(choice, preview.basis)
    } else {
      const text = commandDraft(opened.self, replace.checked)
      if (text) copy(text, 'captain')
    }
  }
  function renderScene() {
    const rescue = scene === 'rescue'
    const size = rescue ? 3 : 2
    for (const b of root.querySelectorAll('[data-scene]'))
      b.setAttribute('aria-pressed', String(b.dataset.scene === scene))
    $('.start').textContent = rescue
      ? 'Start at 13 / 33 on a charged turn. After Rest or Guard, the next two seats choose Strike.'
      : 'Start at ' + opened.self.maxHp + ' / 120. Marshal and the next seat both choose Strike.'
    const head = $('thead')
    head.replaceChildren()
    const header = head.insertRow()
    function heading(row, text, scope) {
      const cell = document.createElement('th')
      cell.scope = scope
      cell.textContent = text
      row.append(cell)
    }
    heading(header, rescue ? 'Response' : 'Lesson', 'col')
    for (let i = 0; i < size; i++) heading(header, preview.seats[i % preview.seats.length].name, 'col')
    const body = $('tbody')
    body.replaceChildren()
    for (const key of rescue ? ['vanguard','guard','regroup'] : ['vanguard','regroup']) {
      const row = body.insertRow()
      const label = key === 'guard' ? 'Guard · either' : (rescue ? 'Rest · ' : '') + skillName(key)
      heading(row, label, 'row')
      const sequence = preview[scene][key]
      for (let i = 0; i < size; i++) {
        const outcome = sequence[i]
        const cell = row.insertCell()
        if (!outcome) {
          cell.textContent = '—'
          cell.setAttribute('aria-label', 'Fight ended')
        } else {
          const [hp, foe] = outcome
          cell.textContent = hp + ' / ' + foe
          cell.classList.toggle('down', hp === 0)
          cell.classList.toggle('won', foe === 0)
        }
      }
    }
    const narrow = Object.values(preview[scene]).some(row => row.some(([hp]) => hp === 1))
    $('.risk').textContent = narrow ? 'One HP is a narrow escape. Compare the whole sequence with your risk limit.'
      : 'A finish avoids the counter. Other hunters can change the phase before a live turn.'
  }
  function paint() {
    for (const button of root.querySelectorAll('[data-path]')) {
      button.disabled = button.dataset.path === learned || stale
      button.setAttribute('aria-pressed', String(button.dataset.path === choice))
    }
    confirm.textContent = !preview ? 'Copy captain preparation draft' : choice
      ? 'Confirm ' + skillName(choice) : 'Choose a lesson'
    confirm.disabled = stale || busy || (preview && (!choice || choice === learned || (learned && !replace.checked)))
    const message = stale ? 'Party state changed. Reopen practice to compare again.' : ''
    if ($('.message').textContent !== message) $('.message').textContent = message
  }
  paint()
  return (state, recovering, activeRun) => {
    if (activeRun || !canPrepareCommand(state) || (preview ? !sameDrillBasis(preview.basis, state.self) :
      state.self.id !== opened.self.id || state.self.rev !== opened.self.rev)) stale = true
    busy = Boolean(preview && (recovering || !state.actions.includes('train')))
    paint()
  }
}
