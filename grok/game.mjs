import './style.css'
import { startFight, apply, forecast } from '../match-server/hollow-v1/fight.mjs'
import { createKing } from './king.mjs'

const $ = (id) => document.getElementById(id)
const moves = [...document.querySelectorAll('[data-move]')]
const embedded = window.parent !== window
const endpoint = 'https://agenturers-grok.mitchellknoth.workers.dev/mcp'
let state = startFight(),
  history = [],
  hero = 'Ashen Knight',
  oath = '',
  counsel = '',
  sound,
  active = false
// Keep the silhouette clear of wrapped text and the responsive controls.
const canvas = $('scene')
function fitScene() {
  const top = document.querySelector('.enemy').getBoundingClientRect().bottom
  canvas.style.top = top + 'px'
  canvas.style.height = Math.max(1, $('message').getBoundingClientRect().top - top) + 'px'
}
const layout = new ResizeObserver(fitScene)
for (const element of [$('arena'), document.querySelector('.enemy'), document.querySelector('.hud')])
  layout.observe(element)
fitScene()
let animate
function still() {
  animate = null
  $('arena').classList.add('still')
  canvas.setAttribute('aria-label', 'The Hollow King floats above a ruined cathedral.')
}
try {
  animate = createKing(canvas)
} catch (error) {
  console.warn('3D unavailable', error)
}
if (!animate) still()
canvas.addEventListener('webglcontextlost', still)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const message = (text) => {
  $('message').textContent = text
}
function draw() {
  canvas.hidden = !state.boss && !animate
  $('boss').style.width = state.boss * 5 + '%'
  $('bossLife').textContent = state.boss + ' / 20 HP'
  $('attack').textContent = state.boss ? 'Incoming attack · ' + forecast(state) : 'Defeated'
  $('hero').textContent = hero
  $('hero').title = hero
  $('hp').textContent = state.hp + ' / 11 HP'
  $('shield').textContent = state.shield + ' shield'
  $('life').style.width = (state.hp / 11) * 100 + '%'
  $('power').textContent = (state.mark ? 7 : 3) + ' damage'
  $('turn').textContent = 'Turn ' + state.turn
  $('remaining').textContent = ['2 actions', '1 action', 'End turn'][state.used.length]
  ;[...$('pips').children].forEach((p, i) => p.classList.toggle('spent', i >= 2 - state.used.length))
  for (const button of moves) {
    const move = button.dataset.move
    button.disabled = apply(state, move) === state
    button.classList.toggle('chosen', !history.length && oath === move)
  }
  const over = !state.hp || !state.boss
  $('end').textContent = over ? 'Fight again' : 'End turn  ›'
}
function tone(frequency, duration) {
  if (!active) return
  const wave = sound.createOscillator(),
    gain = sound.createGain()
  wave.type = 'triangle'
  wave.frequency.value = frequency
  wave.frequency.exponentialRampToValueAtTime(frequency * 0.4, sound.currentTime + duration)
  gain.gain.setValueAtTime(0.22, sound.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, sound.currentTime + duration)
  wave.connect(gain).connect(sound.destination)
  wave.start()
  wave.stop(sound.currentTime + duration)
}
$('sound').onclick = () => {
  sound ??= new AudioContext()
  sound.resume()
  active = !active
  $('sound').setAttribute('aria-pressed', String(active))
  $('sound').setAttribute('aria-label', ($('sound').title = active ? 'Mute sound' : 'Enable sound'))
  $('waves').setAttribute('d', active ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'm16 10 5 5m0-5-5 5')
  tone(490, 0.6)
}
function play(move) {
  const next = apply(state, move)
  if (next === state) return
  const damage = state.boss - next.boss,
    loss = state.hp - next.hp
  history.push(move)
  state = next
  draw()
  message(
    {
      strike: 'Your blade deals ' + damage + ' damage.',
      guard: 'Guard absorbs up to 5 damage this turn.',
      mark: 'The King is marked. Your next strike deals 7 damage.',
      end: loss ? 'The King deals ' + loss + ' damage.' : 'Your guard holds. No damage taken.',
    }[move],
  )
  animate?.(move, state)
  tone({ strike: 172, guard: 490, mark: 690, end: 94 }[move], 0.58)
  if (!reduced.matches) {
    $('hit').textContent = {
      strike: '−' + damage,
      guard: '+5',
      mark: 'Marked',
      end: loss ? '−' + loss : 'Blocked',
    }[move]
    $('hit').animate(
      [
        { opacity: 1, transform: 'translateY(0)' },
        { opacity: 0, transform: 'translateY(-65px)' },
      ],
      { duration: 930 },
    )
    $('flare').style.background =
      'radial-gradient(transparent 30%,' +
      { strike: '#ff733b', guard: '#78caf9', mark: '#c58aff', end: loss ? '#de1b16' : '#a3ebff' }[move] +
      ')'
    $('flare').animate([{ opacity: 0 }, { opacity: 0.52, offset: 0.2 }, { opacity: 0 }], 350)
  }
  if (!state.boss || !state.hp) {
    message(state.hp ? 'The Hollow King has fallen.' : 'You have fallen.')
    finish()
  } else if (state.used.length === 2) $('end').focus({ preventScroll: true })
}
for (const button of moves) button.onclick = () => play(button.dataset.move)
$('end').onclick = () => (state.hp && state.boss ? play('end') : restart())
document.addEventListener('keydown', (event) => {
  if (event.repeat || $('panel').open || event.metaKey || event.ctrlKey || event.altKey) return
  if (['1', '2', '3'].includes(event.key)) moves[Number(event.key) - 1].click()
  if (event.code === 'KeyE') $('end').click()
})
function panel(title, lines, primary, secondary) {
  $('heading').textContent = title
  $('copy').replaceChildren(
    ...lines.filter(Boolean).map((text) => {
      const p = document.createElement('p')
      p.textContent = text
      return p
    }),
  )
  $('notice').textContent = ''
  for (const [id, choice] of [
    ['primary', primary],
    ['secondary', secondary],
  ]) {
    $(id).hidden = !choice
    if (!choice) continue
    $(id).textContent = choice[0]
    $(id).onclick = choice[1]
  }
  $('panel').showModal()
}
const closePanel = () => $('panel').close()
$('close').onclick = closePanel
function restart() {
  closePanel()
  state = startFight()
  history = []
  draw()
  animate?.('', state)
  message(opening())
}
function opening() {
  return oath
    ? 'Grok suggests ' + oath + ' as your first move.'
    : 'Choose two different moves, then end your turn.'
}
$('help').onclick = () =>
  panel(
    'How to play',
    [
      'Defeat the King before you lose all 11 health. Each turn, choose up to two different moves.',
      'Mark adds 4 damage to your next Strike, even next turn. Guard blocks up to 5 damage this turn. End turn lets the King attack.',
      (animate ? 'Drag to inspect the King. ' : '') + 'Use 1, 2, 3 for moves and E to end your turn.',
    ],
    ['Continue', closePanel],
    ['Restart battle', restart],
  )

// Grok Bot embeds the card in an opaque-origin sandbox. Only accept its parent.
let requestId = 0
const send = (method, params, id) =>
  parent.postMessage({ jsonrpc: '2.0', method, params, ...(id === undefined ? {} : { id }) }, '*')
function askGrok() {
  const situation =
    'Turn ' +
    state.turn +
    ', ' +
    state.hp +
    ' HP, ' +
    state.shield +
    ' shield, King ' +
    state.boss +
    ' HP, incoming ' +
    forecast(state) +
    ', marked ' +
    Boolean(state.mark) +
    ', moves used ' +
    (state.used.join(', ') || 'none') +
    '.'
  const prompt =
    !state.hp || !state.boss
      ? 'I just ' +
        (state.hp ? 'defeated' : 'fell to') +
        ' the Hollow King in Agenturers on turn ' +
        state.turn +
        '. Give me a short dark fantasy epitaph and a strategy for the next duel.'
      : 'Advise me on my next move in Agenturers. ' +
        situation +
        ' Two distinct moves per turn. Strike deals 3, Mark adds 4 to the next strike, Guard blocks 5 this turn. End turn triggers the attack.'
  if (embedded) {
    send('ui/message', { role: 'user', content: [{ type: 'text', text: prompt }] }, ++requestId)
    closePanel()
  } else {
    location.href = 'grokbot://app/v1/prompt?text=' + encodeURIComponent(prompt)
    $('notice').textContent = 'Send the prepared message in Grok Bot to get advice.'
  }
}
function finish() {
  panel(
    state.hp ? 'King vanquished' : 'You have fallen',
    [
      hero + ' · Turn ' + state.turn + ' · ' + state.hp + ' HP remaining',
      state.hp
        ? 'The cathedral falls silent. Your oath is fulfilled.'
        : 'The King still holds the Meridian. Try pairing Mark with Strike.',
    ],
    ['Fight again', restart],
    ['Tell Grok Bot', askGrok],
  )
}
$('grok').onclick = () =>
  panel(
    'Grok Bot',
    [
      counsel || 'Ask your Bot to read the battlefield and suggest your next move.',
      embedded
        ? 'Your current turn and combat stats will be added to the message box.'
        : 'To play inside Grok Bot, add Agenturers as a remote HTTPS connector in Connect apps. Ask your Bot to play Agenturers.',
    ],
    ['Ask Grok Bot', askGrok],
    embedded
      ? ['Continue', closePanel]
      : [
          'Copy connector URL',
          async () => {
            try {
              await navigator.clipboard.writeText(endpoint)
              $('notice').textContent = 'Connector URL copied.'
            } catch {
              $('notice').textContent = endpoint
            }
          },
        ],
  )
if (embedded) {
  $('arena').classList.add('inline')
  window.addEventListener('message', (event) => {
    const data = event.data
    if (event.source !== parent || data?.jsonrpc !== '2.0') return
    if (data.id === 'init' && data.result) {
      send('ui/notifications/initialized', {})
      new ResizeObserver(() =>
        send('ui/notifications/size-changed', { height: $('arena').offsetHeight }),
      ).observe($('arena'))
    }
    if (
      data.method === 'ui/notifications/tool-result' ||
      data.method === 'ui/notifications/tool-input'
    ) {
      const args = data.params?.structuredContent ?? data.params?.arguments
      if (!args || history.length) return
      if (typeof args.hero === 'string') hero = args.hero.trim().slice(0, 40) || hero
      if (typeof args.counsel === 'string') counsel = args.counsel.trim().slice(0, 240)
      if (['strike', 'guard', 'mark'].includes(args.oath)) oath = args.oath
      draw()
      message(opening())
    }
  })
  send(
    'ui/initialize',
    {
      appInfo: { name: 'Agenturers', version: '1.0.0' },
      appCapabilities: {},
      protocolVersion: '2026-01-26',
    },
    'init',
  )
}
draw()
message(opening())
