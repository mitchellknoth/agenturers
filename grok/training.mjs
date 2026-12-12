import { portrait } from './company.mjs'
import { skillName } from './party.mjs'
import './training.css'

// Preserve the draft lineup when browsing skills. Only an acknowledged party
// change can determine who actually receives the next combat turn.
export function trainingPanel(root, train) {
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
    <div class="apprentice">
      <div><small>Seer · Lv 3</small><h3>Glasswing</h3><span></span></div>
    </div>
    <div class="paths">
      <button data-skill="trace">
        <svg aria-hidden="true" viewBox="0 0 64 64"><path d="M3 32Q32-5 61 32Q32 69 3 32ZM32 3V61M22 23L32 12L42 23M22 41L32 52L42 41"/><path fill="currentColor" d="M23 32L32 19L41 32L32 45Z"/></svg>
        <strong>Trace</strong><span>Mark → Strike</span>
        <em>On the next turn, Strike counts as marked even after the mark fades.</em>
      </button>
      <button data-skill="wellspring">
        <svg aria-hidden="true" viewBox="0 0 64 64"><path d="M32 3C31 13 14 24 14 36A18 18 0 0 0 50 36C50 24 33 13 32 3ZM9 38Q5 48 17 55M55 38Q59 48 47 55"/><path fill="currentColor" d="M32 21Q32 34 21 36Q32 37 32 49Q32 37 43 36Q32 34 32 21Z"/></svg>
        <strong>Wellspring</strong><span>Rest → Strike or Mark</span>
        <em>Rest in battle to add 6 damage to Strike or Mark on the next turn.</em>
      </button>
    </div>
    <p role="status"></p><button id="train" class="gold"></button>`
  const banner = lesson.querySelector('.apprentice')
  banner.prepend(portrait({ name: 'Glasswing' }))
  const [team, skills] = nav.children
  const paths = Array.from(lesson.querySelectorAll('[data-skill]'))
  const message = lesson.querySelector('p')
  const confirm = lesson.querySelector('#train')
  root.append(nav, formation, lesson)
  function showSkills(open) {
    formation.hidden = open
    lesson.hidden = !open
    team.setAttribute('aria-pressed', String(!open))
    skills.setAttribute('aria-pressed', String(open))
    root.closest('dialog').scrollTop = 0
  }
  showSkills(false)
  let selected, previous, current, busy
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
    if (!confirm.hidden && !confirm.disabled) train(selected)
  }
  function paint() {
    const { self, tactics, party, actions } = current
    const learned = tactics.training.Glasswing
    const slot = party.findIndex((p) => p.name === 'Glasswing' && p.role === 'seer')
    const next = party[(slot + 1) % party.length]
    const pending = formation.querySelector('#saveParty')?.dataset.dirty === 'true'
    const unlocked = self.level >= 3
    const editable = actions.includes('train') && unlocked && !pending
    if (previous !== learned) selected = null
    previous = learned
    const info = slot < 0 ? 'In reserve' : 'Pass to ' + next.name
    banner.querySelector('h3 + span').textContent = info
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
    if (message.textContent !== hint) message.textContent = hint
    confirm.hidden = !editable
    confirm.disabled = busy || !selected
    confirm.textContent = selected ? 'Learn ' + skillName(selected) : 'Choose a path'
  }
  return (state, recovering) => {
    current = state
    busy = recovering
    if (!lesson.hidden) paint()
  }
}
