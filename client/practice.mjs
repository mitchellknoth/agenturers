import {apply, startFight} from './hollow-v1/fight.mjs'
import {meters, renderParty} from './board.mjs'

const byId = id => document.getElementById(id)
const copies = new Map()
let selected, fight

export function clearPractice() {
  selected = fight = null
  byId('practice').hidden = byId('play').hidden = true
  byId('cards').replaceChildren()
}

export function selectPracticeCard(card) {
  // A revision includes its template ID. Practice copies belong to this page visit.
  if (!copies.has(card.revision)) copies.set(card.revision, {id:crypto.randomUUID(), card})
  selected = copies.get(card.revision)
  byId('play').hidden = false
}

function paint() {
  const terminal = fight.hp === 0 || fight.boss === 0
  byId('meters').textContent = meters(fight)
  byId('result').textContent = (terminal ? (fight.hp ? 'Victory. ' : 'Defeat. ') : '') + fight.message
  byId('end').hidden = terminal
  for (const button of byId('cards').children) {
    button.disabled = terminal || fight.used.includes(button.id) || fight.used.length >= 2 ||
      (button.id === 'mark' && fight.mark > 0)
  }
}

byId('play').onclick = () => {
  if (!selected) return
  fight = startFight()
  renderParty(byId('cards'), selected)
  byId('practice').hidden = false
  paint()
  byId(selected.card.move).focus()
}
function move(action) {
  if (!fight || !selected) return
  fight = apply(fight, action, {mode:'casual'}, {[selected.card.move]:selected.id})
  paint()
}
byId('cards').onclick = event => {
  const button = event.target.closest('button')
  if (button && !button.disabled) move(button.id)
}
byId('end').onclick = () => move('end')
