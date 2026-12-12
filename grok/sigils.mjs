import './sigils.css'
import { sigilHistory } from './sigil-panel.mjs'
import slate from './art/slate.jpg'

// Static art only. Names and other values from the world go through textContent.
const seals = {
  ember: {
    name: 'Ember',
    effect: '+4 Strike damage',
    detail: 'Finish a foe before it can counter.',
    gem: `<path d="M80 27C91 55 54 66 66 84Q72 79 76 66Q84 86 101 79Q109 71 106 58C137 98 106 123 80 125C53 122 29 95 53 65Q49 79 58 82C49 59 79 51 80 27Z"/>
      <path d="M80 125Q43 106 58 82Q64 98 74 92L88 61L97 93L111 83Q114 110 80 125Z" fill="#af301e"/>
      <path d="M80 123Q54 107 80 82L88 102L95 96Q100 111 80 123Z" fill="#fff4b2"/>
      <path d="M96 38L101 47L95 61L91 50ZM42 84L34 78L33 67ZM60 44L55 55L54 48Z"/>`,
  },
  stone: {
    name: 'Stone',
    effect: '−3 counter damage',
    detail: 'Counters always deal at least 1 damage.',
    gem: `<path d="M80 32L117 52L110 97L80 128L50 97L43 52Z" fill="#172444"/>
      <path d="M80 32L117 52L103 59L80 44L57 59L43 52ZM43 52L57 59L62 91L80 128L50 97ZM117 52L103 59L98 91L80 128L110 97Z"/>
      <path d="M80 49L98 70L80 111L62 70Z"/>
      <path d="M62 70L80 72L98 70L80 111Z" fill="#4373c9"/>
      <path d="M80 49V111L62 70Z" fill="#fff" opacity=".48"/>
      <path d="M38 57L32 67L40 87ZM122 57L128 67L120 87Z"/>`,
  },
  bloom: {
    name: 'Bloom',
    effect: 'Rest heals up to 22 HP',
    detail: 'Recover up to 10 extra HP per Rest.',
    gem: `<path d="M80 124Q43 116 37 79Q59 85 71 101Q52 87 52 54Q68 63 74 77Q63 52 80 31Q97 52 86 77Q92 63 108 54Q108 87 89 101Q101 85 123 79Q117 116 80 124Z"/>
      <path d="M80 124Q74 96 52 54Q55 89 80 124ZM80 124Q86 96 108 54Q105 89 80 124ZM80 124L37 79Q47 107 80 124ZM80 124L123 79Q113 107 80 124Z" fill="#187566"/>
      <path d="M80 45L83 66L80 87L77 66ZM80 125L70 103L80 82L90 103ZM39 56L45 68L41 72L36 61ZM121 56L115 68L119 72L124 61Z" fill="#fffdcb"/>`,
  },
}

function medallion(id) {
  const ticks = Array.from(
    { length: 24 },
    (_, i) =>
      `<path transform="rotate(${i * 15} 80 80)" d="${i % 3 ? 'M80 13V20' : 'M80 3L84 16L80 24L76 16Z'}"/>`,
  ).join('')
  return `<svg aria-hidden="true" viewBox="0 0 160 160">
    <defs>
      <linearGradient id="cut-${id}" x2="0" y2="1">
        <stop stop-color="#fff8cb"/><stop offset=".44" stop-color="currentColor"/>
        <stop offset=".77" stop-color="currentColor" stop-opacity=".48"/><stop offset="1" stop-color="#fff2ac"/>
      </linearGradient>
    </defs>
    <circle cx="80" cy="80" r="69" fill="none" stroke="#b9945b"/>
    <circle cx="80" cy="80" r="65" fill="none" stroke="#f1cc8c" stroke-dasharray="1 3.25"/>
    <g fill="url(#cut-${id})" stroke="#e2be80" stroke-width=".85">${ticks}</g>
    <circle cx="80" cy="80" r="57" fill="none" stroke="currentColor" stroke-opacity=".65"/>
    <g class="jewel" stroke="#ffefba" stroke-width="1.2" stroke-linejoin="round" fill="url(#cut-${id})">${seals[id].gem}</g>
  </svg>`
}

export function sigilTitle(key) {
  return seals[key]?.name || 'Sigils'
}

export function showSigils(container, choose, inspect) {
  container.closest('dialog').style.setProperty('--slate', `url("${slate}")`)
  let selected = null,
    recovering = false
  const list = document.createElement('div')
  list.id = 'seals'
  const message = document.createElement('p')
  message.setAttribute('role', 'status')
  const confirm = document.createElement('button')
  confirm.className = 'gold'
  confirm.id = 'attune'
  confirm.disabled = true
  confirm.textContent = 'Choose a sigil'
  confirm.onclick = () => choose?.(selected)
  const choices = Object.entries(seals).map(([id, seal]) => {
    const b = document.createElement('button')
    b.dataset.sigil = id
    b.innerHTML = `${medallion(id)}<strong>${seal.name}</strong><span>${seal.effect}</span><em>${seal.detail}</em>`
    b.onclick = () => {
      selected = id
      confirm.textContent = 'Attune to ' + seal.name
      confirm.disabled = recovering
      for (const c of choices) c.setAttribute('aria-pressed', String(c === b))
    }
    list.append(b)
    return b
  })
  container.append(list, message, confirm)
  const history = sigilHistory(container, inspect, sigilTitle)
  // Polling updates the open reader too. Preserve keyboard focus and a pending
  // selection until the server rules or the character's attunement change.
  return (state, busy, expedition) => {
    const { self, tactics } = state
    history(state, expedition)
    recovering = busy
    const available = (choose && tactics?.sigils) || []
    if (!available.includes(selected)) selected = null
    for (const button of choices) {
      const id = button.dataset.sigil
      button.classList.toggle('active', self.sigil === id)
      button.disabled = !available.includes(id)
      button.setAttribute('aria-pressed', String(id === selected))
    }
    confirm.hidden = !available.length
    confirm.disabled = !selected || busy
    if (!selected) confirm.textContent = 'Choose a sigil'
    const text =
      self.level < 2
        ? 'Reach level 2 to unlock a sigil. ' + (50 - self.xp) + ' XP to go.'
        : !choose
          ? self.sigil
            ? 'Active sigil · ' + sigilTitle(self.sigil)
            : 'No sigil chosen yet.'
          : !self.hp
            ? 'Revive before attuning.'
            : state.battle
              ? 'Finish the encounter to change sigils.'
              : !self.sigil
                ? 'Choose one blessing. You can switch at full health.'
                : 'Active · ' +
                  sigilTitle(self.sigil) +
                  (available.length
                    ? ' · Choose another to switch.'
                    : ' · Restore full health to switch.')
    if (message.textContent !== text) message.textContent = text
  }
}
