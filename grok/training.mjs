import { runeResult } from './rune-text.mjs'
import { canPrepareCommand } from './first-command.mjs'
import { drillSeat } from './drill.mjs'
import { portrait } from './company.mjs'
import { skillName } from './party.mjs'
import './training.css'

// Reuse the original Glasswing lesson emblems. Color and lettering keep
// the other choices distinct without adding to the bundled artwork.
const seerEmblems = [
  '<path d="M3 32Q32-5 61 32Q32 69 3 32ZM32 3V61M22 23L32 12L42 23M22 41L32 52L42 41"/><path fill="currentColor" d="M23 32L32 19L41 32L32 45Z"/>',
  '<path d="M32 3C31 13 14 24 14 36A18 18 0 0 0 50 36C50 24 33 13 32 3ZM9 38Q5 48 17 55M55 38Q59 48 47 55"/><path fill="currentColor" d="M32 21Q32 34 21 36Q32 37 32 49Q32 37 43 36Q32 34 32 21Z"/>',
]
const lessons = {
  Glasswing: {
    role: 'seer',
    paths: [
      ['trace', 'Mark → Strike', 'On the next turn, Strike counts as marked even after the mark fades.'],
      ['wellspring', 'Rest → Strike or Mark', 'Rest in battle to add 6 damage to Strike or Mark on the next turn.'],
    ],
  },
  Ironwright: {
    role: 'warden',
    paths: [
      ['cover', 'Guard → Strike or Mark', 'Guard to reduce the next attack’s counter by 6 after Stone, to a minimum of 1.'],
      ['challenge', 'Mark → Strike', 'Mark to add 6 damage to the next turn’s Strike, even if the public mark fades.'],
    ],
  },
  Marshal: {
    role: 'warden',
    paths: [],
  },
  Runekeeper: {
    role: 'seer',
    paths: [
      ['dawn', 'Mark a fresh foe', 'Deal up to 6 extra damage while the foe is at full HP.'],
      ['dusk', 'Mark through a charge', 'If the foe survives, pay the cheaper of the charged and ordinary Mark counters.'],
    ],
  },
  Pathfinder: {
    role: 'ranger',
    paths: [
      ['quarry', 'Strike at half health', 'Pathfinder’s Strike deals 4 extra damage when the foe starts the turn at half HP or less.'],
      ['volley', 'Marked Strike → Mark', 'Strike a marked foe to add 8 damage to the next turn’s Mark. Trace also counts.'],
    ],
  },
}

// Preserve the draft lineup when browsing skills. A lesson changes only
// after the server accepts the captain's selected member and skill.
export function trainingPanel(root, train, rehearse, activeRun) {
  const formation = document.createElement('section')
  formation.id = 'formation'
  formation.append(...root.childNodes)
  const nav = document.createElement('div')
  nav.id = 'lessons'
  nav.innerHTML =
    '<button aria-controls="formation">Formation</button><button aria-controls="training">Training</button>'
  const lesson = document.createElement('section')
  lesson.id = 'training'
  lesson.innerHTML = `
    <div class="students" role="group" aria-label="Choose a companion"></div>
    <div class="apprentice"><div><small></small><h3></h3><span></span></div></div>
    <div class="paths"><button><strong></strong><span></span><em></em></button>
      <button><strong></strong><span></span><em></em></button></div>
    <p role="status"></p><button id="train" class="gold"></button>
    <button id="rehearse">Rehearse Crownfall</button><p id="drillHint"></p>`
  const banner = lesson.querySelector('.apprentice')
  const students = lesson.querySelector('.students')
  const [team, skills] = nav.children
  const paths = Array.from(lesson.querySelector('.paths').children)
  const message = lesson.querySelector('p')
  const confirm = lesson.querySelector('#train')
  root.append(nav, formation, lesson)
  let member, selected, previous, current, busy, runeBasis

  function select(name) {
    member = name
    selected = previous = null
    const { role, paths: descriptions } = lessons[name]
    banner.querySelector('.face')?.remove()
    banner.prepend(portrait({ name }))
    banner.querySelector('small').textContent = skillName(role) + (name === 'Runekeeper' ? ' · Lv 5' : ' · Lv 3')
    banner.querySelector('h3').textContent = name
    paths.forEach((button, i) => {
      if (!descriptions[i]) return
      const [id, trigger, effect] = descriptions[i]
      button.dataset.skill = id
      button.querySelector('svg')?.remove()
      if (name === 'Glasswing') button.insertAdjacentHTML('afterbegin',
        '<svg aria-hidden="true" viewBox="0 0 64 64">' + seerEmblems[i] + '</svg>')
      button.querySelector('strong').textContent = skillName(id)
      button.querySelector('span').textContent = trigger
      button.querySelector('em').textContent = effect
    })
  }
  for (const name of Object.keys(lessons)) {
    const button = document.createElement('button')
    button.textContent = name
    button.onclick = () => {
      select(name)
      paint()
    }
    students.append(button)
  }
  function showSkills(open) {
    formation.hidden = open
    lesson.hidden = !open
    team.setAttribute('aria-pressed', String(!open))
    skills.setAttribute('aria-pressed', String(open))
    root.closest('dialog').scrollTop = 0
  }
  showSkills(false)
  team.onclick = () => showSkills(false)
  skills.onclick = () => {
    showSkills(true)
    paint()
  }
  for (const button of paths) {
    button.onclick = () => {
      selected = button.dataset.skill
      paint()
    }
  }
  confirm.onclick = () => {
    if (!confirm.hidden && !confirm.disabled) train(member, selected)
  }
  const rehearsal = lesson.querySelector('#rehearse')
  const drillHint = lesson.querySelector('#drillHint')
  rehearsal.onclick = () => { if (!rehearsal.disabled) rehearse(member) }
  function paint() {
    const { self, tactics, party, actions } = current
    if (!Object.hasOwn(tactics.training, member))
      select(Object.keys(lessons).find((name) => Object.hasOwn(tactics.training, name)))
    for (const button of students.children) {
      button.hidden = !Object.hasOwn(tactics.training, button.textContent)
      button.setAttribute('aria-pressed', String(button.textContent === member))
    }
    const learned = tactics.training[member]
    const slot = party.findIndex((p) => p.name === member && p.role === lessons[member].role)
    const next = party[(slot + 1) % party.length]
    const pending = formation.querySelector('#saveParty')?.dataset.dirty === 'true'
    const rune = member === 'Runekeeper'
    const unlocked = self.level >= (rune ? 5 : 3)
    const editable = actions.includes('train') && unlocked && !pending && !(rune && activeRun())
    const command = member === 'Marshal'
    rehearsal.hidden = !command && member !== 'Ironwright'
    rehearsal.textContent = command ? 'Compare First Command lessons' : 'Rehearse Crownfall'
    const available = command ? canPrepareCommand(current) && (learned || current.town === 'Cinderwatch') :
      drillSeat(current) !== null
    rehearsal.disabled = !available || pending || activeRun()
    drillHint.hidden = rehearsal.hidden || !rehearsal.disabled
    drillHint.textContent = activeRun() ? 'Finish the shared expedition before rehearsal.'
      : pending ? 'Confirm your formation before rehearsal.'
        : command ? !unlocked ? 'First Command opens at 100 XP.'
          : !self.sigil ? 'Choose a sigil from your level badge first.'
            : 'Return alive, outside battle, to ' + (learned ? 'any town.' : 'Cinderwatch for your first lesson.')
        : slot < 0 || party.length < 2 ? 'Add Ironwright and a partner to the confirmed formation.'
          : 'Rehearse in Cinderwatch at level 3 while alive and outside battle.'
    lesson.querySelector('.paths').hidden = command
    if (rune) {
      const basis = self.id + '/' + self.rev
      if (runeBasis !== basis) selected = null
      runeBasis = basis
    }
    if (previous !== learned) selected = null
    previous = learned
    banner.querySelector('h3 + span').textContent = slot < 0 ? 'In reserve' : 'Next turn · ' + next.name
    for (const button of paths) {
      const id = button.dataset.skill
      button.disabled = !editable || id === learned
      button.classList.toggle('learned', id === learned)
      button.setAttribute('aria-pressed', String(id === selected))
    }
    const hint = !unlocked
      ? 'Training opens at level 3 · ' + (100 - self.xp) + ' XP to go.'
      : pending
        ? 'Confirm your formation before training.'
        : !editable
          ? 'Return to town alive and out of battle to train.'
          : learned
            ? 'Change paths for free in any town. This replaces ' + skillName(learned) + '.'
            : 'Choose one path. You can switch for free in any town.'
    const help = command ? (learned ? 'Current lesson · ' + skillName(learned) :
      'Compare opening a fresh hunt with recovering under a charge before choosing your lesson.') : hint
    const guidance = rune ? [
      activeRun() ? 'Finish the shared expedition before training.' : help,
      'The last demonstrated effect stays on the public party card.',
      current.lastPartyRune && 'Last rune used · ' + runeResult(current.lastPartyRune),
    ].filter(Boolean).join(' ') : help
    if (message.textContent !== guidance) message.textContent = guidance
    confirm.hidden = command || !editable
    confirm.disabled = busy || !selected
    confirm.textContent = selected ? 'Learn ' + skillName(selected) : 'Choose a path'
  }
  return (state, recovering) => {
    current = state
    busy = recovering
    if (!lesson.hidden) paint()
  }
}
