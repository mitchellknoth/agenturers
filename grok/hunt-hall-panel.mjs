import './hunt-hall.css'
import { encounterXp } from './regions.mjs'

export function huntHallPanel(root, state, { confirm, browse, busy }) {
  const hall = state.tactics?.huntHall
  const hunt = state.hunts.find(h => h.id === hall?.target)
  if (!hunt) return
  const atHall = state.town === 'Dawnpost' && !state.battle && state.self.hp > 0
  root.className = 'hunt-hall'
  const section = document.createElement('section')
  const title = document.createElement('h3')
  title.textContent = hall.status === 'mounted' ? '⚑ Kiln pennant' : 'Under the Bell'
  const text = msg => {
    const p = document.createElement('p')
    p.textContent = msg
    section.append(p)
  }
  section.append(title)
  if (hall.status === 'mounted') text('Mounted at Dawnpost for your victory under the bell.')
  else if (hall.status === 'won') text(atHall ? 'Challenge complete. Mount your kiln pennant here.' : 'Challenge complete. Return to Dawnpost to mount your kiln pennant.')
  else {
    text('On one Kiln Regent life, command Guard against its charged counter and land a Strike or Mark yourself. A shared kill counts while your personal hit still qualifies. Delegated turns cannot fill either requirement.')
    if (hall.status === 'pinned') {
      if (hall.forfeited) text('Attempt forfeited. Try again when the Regent returns.')
      else text((hall.guarded ? 'Charged Guard recorded' : 'Charged Guard needed') + ' · ' +
        (hall.hit ? 'Personal hit recorded at inspection' : 'Personal hit needed'))
    }
    text('Hit credit lasts up to 60 seconds and can be displaced. Fleeing or falling forfeits this attempt. The pennant adds no XP or stats.')
  }
  const moves = Math.ceil(Math.hypot(hunt.x-state.self.x, hunt.z-state.self.z)/12)
  text(hunt.name + ' · ' + hunt.region + ' · ' + (hunt.hp ? hunt.hp + '/' + hunt.maxHp + ' HP · ' +
    (hunt.charged ? 'Charged counter next' : 'Counter ' + hall.counter + ' of 3') : 'Recovering') +
    ' · ' + moves + ' uninterrupted moves to home')
  if (atHall) {
    text('Normal kill credit ' + encounterXp(hunt.level) + ' XP' +
      (hunt.earned ? ' · First-clear bonus already earned.' : ' + ' + hunt.bonusXp + ' first-clear XP.'))
    const rallies = state.hunts.filter(h => h.hp && h.contributors > 0)
    text(rallies.length ? 'Active hunts · ' + rallies.map(h => h.name + ' (' + h.contributors + ')').join(', ') :
      'No active rallies at inspection.')
  }
  root.replaceChildren(section)
  if (atHall && hall.status === 'mounted') {
    const map = document.createElement('button')
    map.textContent = 'Browse the next hunt'
    map.onclick = browse
    root.append(map)
    return
  }
  const action = hall.status === 'available' ? 'pin_bell' : hall.status === 'won' ? 'mount_pennant' : null
  if (!atHall || !action) return
  const button = document.createElement('button')
  button.textContent = action === 'pin_bell' ? 'Pin Under the Bell' : 'Mount kiln pennant'
  button.disabled = busy || !state.tactics.legalActions.includes(action)
  if (button.disabled) text('Finish the current action and reopen the hall to choose.')
  button.onclick = () => {
    button.disabled = true
    confirm(action)
  }
  root.append(button)
}
