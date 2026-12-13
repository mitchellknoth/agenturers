import { copyText } from './clipboard.mjs'
import { lampBasis, lampDraft, lampPlay } from './lamplight.mjs'
import { keepLightOpen } from './keep-light.mjs'
import './lamp-panel.css'

const signs = {
  empty: ['Two unlit wicks', 'The first traveler leaves a flame for someone who comes after.'],
  waiting: ['One light waits', 'Someone left a flame. Another traveler can light the second wick.'],
  paired: ['Both lamps burn', 'A traveler answered. The next flame will begin a new pair.'],
}
const memories = {
  waiting: 'You left this light. Return later to see if someone answers.',
  received: 'Someone answered your light. That memory stays with you.',
  answered: 'You answered a light. Its keeper will see your reply when they return.',
}

// The two panes mirror the facets and crossed braces of the stand in the yard.
function lantern(x) {
  return `<g class="wick" transform="translate(${x} 0)">
    <path d="M0 5v11m0 0c-16 8-14 14-7 19m7-19c16 8 14 14 7 19" stroke-width="2"/>
    <path d="M-23 42-11 33h22l12 9 2 6h-50zM-18 95h36l4 6-13 6H-9l-13-6z" fill="#63412d"/>
    <path d="M-21 49h42l-4 46h-34z" class="glass"/>
    <path d="M-21 49-9 60H9l12-11M-17 95l9-10H8l9 10M-9 60l1 25M9 60 8 85" opacity=".65"/>
    <path d="M0 84c-11-3-3-12-1-23 3 8 14 19 1 23Z" class="flame" stroke="none"/>
    <path d="M-23 43h46M-15 100h30M-6 108l6 7 6-7M0 115v5" stroke="#ffe1a6" stroke-width="1.5"/>
  </g>`
}

export function lampPanel(root, { watching, active, fresh, act, tell, protect }) {
  root.className = 'lamp-yard'
  root.innerHTML = `
    <svg viewBox="0 0 310 125" fill="none" stroke="#c9945d" aria-hidden="true">
      <path d="M4 57h34l34-32 27-20h112l27 20 34 32h34M22 49h15L70 18l27-16h116l27 16 33 31h15" opacity=".4"/>
      <path d="M57 68l4 5-4 5-4-5zM253 68l4 5-4 5-4-5zM155 46l4 13 10 4-10 4-4 13-4-13-10-4 10-4z" fill="#ffdd94"/>
      <path d="M155 9v28M155 89v22M42 73h-9m235 0h9" opacity=".55"/>
      ${lantern(103)}${lantern(207)}
    </svg>
    <div class="lamp-review" role="status" aria-atomic="true" tabindex="-1">
      <strong></strong><p></p>
    </div>
    <button id="lampStory" type="button" hidden></button>
    <p class="lamp-rule"></p>
    <div class="lamp-confirm" hidden>
      <label><input type="checkbox"> All expedition chats have stopped</label>
      <button id="placeLight" type="button" class="gold" disabled></button>
    </div>
    <textarea rows="4" aria-label="Copy the lamp draft manually" hidden readonly></textarea>
    <button id="reviewStand" type="button" hidden>Review the lamps</button>`
  const find = (key) => root.querySelector(key)
  const message = find('[role=status]'),
    title = find('strong'),
    detail = find('p')
  const rule = find('.lamp-rule'),
    confirm = find('.lamp-confirm'),
    check = find('input')
  const commit = find('#placeLight'),
    manual = find('textarea'),
    story = find('#lampStory')
  const review = find('#reviewStand')
  let basis,
    script,
    checking = false,
    inactive = false,
    busy = false,
    current,
    running
  const same = (candidate) => candidate && basis && JSON.stringify(candidate) === JSON.stringify(basis)
  function status(heading, text) {
    title.textContent = heading
    detail.textContent = text
  }
  function clear() {
    confirm.hidden = manual.hidden = true
    check.checked = false
    manual.value = ''
    commit.disabled = true
    story.hidden = true
  }
  function advance() {
    root.closest('dialog').scrollTop = 0
    message.focus({ preventScroll: true })
  }
  function changed(text = 'The lamps or your party changed. Review the yard again.') {
    inactive = true
    clear()
    delete root.dataset.state
    rule.hidden = true
    review.hidden = false
    status('Visit changed', text)
    advance()
  }
  function draw(state) {
    clear()
    inactive = false
    review.hidden = true
    basis = lampBasis(state, watching)
    if (!basis) return changed('Visit the stand in Cinderwatch outside battle.')
    const { earned, result, offer } = basis
    root.dataset.state = basis.state
    status(...signs[basis.state])
    script = lampPlay(state)
    if (script && tell) {
      story.textContent = 'Watch · ' + script.title
      story.hidden = false
    }
    rule.hidden = false
    if (result) rule.textContent = memories[result]
    else if (!earned)
      rule.textContent =
        'Earn the Ivory Castellan trophy at the Pale Keep, then return here. The lamp is optional.'
    else if (!keepLightOpen) rule.textContent = 'The stand is closed to new lights.'
    else if (running) rule.textContent = 'Finish the shared expedition before choosing a light.'
    else if (!offer) {
      rule.textContent = 'No choice available. Check again after recovery.'
      review.hidden = false
    } else {
      rule.textContent = watching
        ? 'The original captain must check eligibility and ask you first. Copying sends nothing.'
        : 'One light per hero. This spends one action, adds no XP and closes older drafts. Your name stays private.'
      commit.textContent = watching
        ? 'Copy a decision for the captain'
        : offer.choice === 'leave'
          ? 'Leave a light'
          : 'Answer this light'
      confirm.hidden = false
    }
  }
  function enable() {
    commit.disabled = inactive || busy || checking || running || !check.checked
    check.disabled = busy || checking
    // A returned receipt may still carry recovery time. A scene spends no turn.
    story.disabled = checking
    review.disabled = checking
  }
  check.onchange = enable
  review.onclick = async (event) => {
    if (!active() || checking) return
    protect(event)
    checking = true
    enable()
    const state = await fresh().catch(() => null)
    if (!active()) return
    checking = false
    if (!state) changed('Could not check the yard. Try again in a moment.')
    else {
      draw(state)
      advance()
    }
    enable()
  }
  story.onclick = (event) => {
    if (!active() || inactive || checking || story.hidden) return
    if (!same(lampBasis(current, watching))) return changed()
    tell(script, event)
  }
  commit.onclick = async (event) => {
    if (!active() || commit.disabled || confirm.hidden || !basis?.offer) return
    protect(event)
    checking = true
    enable()
    const original = basis
    const state = await fresh().catch(() => null)
    const valid = () =>
      active() &&
      !inactive &&
      !running &&
      basis === original &&
      check.checked &&
      same(lampBasis(current, watching))
    if (!active()) return
    if (!state || !same(lampBasis(state, watching)) || busy || !valid()) {
      checking = false
      if (!inactive) changed(state ? undefined : 'Could not check the yard. No decision was sent.')
      enable()
      return
    }
    if (watching) {
      const draft = lampDraft(state)
      try {
        if (draft && (await copyText(draft, valid)) && valid())
          status('Draft copied', 'Send it in the original captain’s chat. No game action was taken.')
      } catch {
        if (valid()) {
          status('Copy manually', 'Send the selected draft in the original captain’s chat.')
          manual.value = draft
          manual.hidden = false
          manual.focus()
          manual.select()
        }
      } finally {
        checking = false
        enable()
      }
      return
    }
    // Never retry an uncertain write or substitute a fresh offer. Read the
    // private receipt even if the other light was answered at the same rev.
    inactive = true
    clear()
    rule.hidden = true
    status('Checking your light…', 'Looking for your receipt.')
    advance()
    await act(original)
    if (!active()) return
    const receipt = await fresh().catch(() => null)
    if (!active()) return
    checking = false
    if (receipt?.self.id === original.hero && receipt.tactics?.keepLight?.result) {
      draw(receipt)
      advance()
    } else changed('Could not confirm a light. Review the yard before choosing again.')
    enable()
  }
  return (state, locked, expedition) => {
    current = state
    busy = locked
    const old = running
    running = expedition
    if (!basis && !inactive) draw(state)
    else if (!inactive && (!same(lampBasis(state, watching)) || running !== old)) {
      if (!checking && confirm.hidden && !manual.value && !check.checked) draw(state)
      else changed()
    }
    enable()
  }
}
