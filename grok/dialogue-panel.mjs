import { atBridge } from './dialogue.mjs'
import './dialogue.css'

// Use the names on the currently rendered stage. A local label, prompt
// or watch payload can never become a spoken line.
export function storyPanel(world) {
  const byId = (id) => document.getElementById(id)
  const studio = byId('studio'),
    story = byId('story')
  const next = byId('nextLine'),
    again = byId('repeatLine')
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  let openingTap,
    lines = [],
    cursor = 0
  function perform() {
    const line = lines[cursor]
    // Cut back to the person being addressed, even if the one before
    // them has left the shot. A solo speaker looks into the camera.
    const partner = lines[cursor - 1]?.speaker ?? lines[1]?.speaker
    world.dialogue(line, partner === line.speaker ? undefined : partner, cursor % 2 ? -1 : 1)
  }
  function read() {
    byId('speaker').textContent = lines[cursor].speaker
    byId('words').textContent = lines[cursor].text
    byId('lineNumber').textContent = cursor + 1 + ' / ' + lines.length
    next.firstElementChild.textContent = cursor === lines.length - 1 ? 'Finish' : 'Next'
    perform()
  }
  function close(focus = true) {
    if (story.hidden) return
    lines = []
    story.hidden = true
    studio.hidden = false
    world.dialogue(null)
    if (focus) byId('talk').focus()
  }
  function syncMotion() {
    if (!story.hidden && reduced.matches && document.activeElement === again) next.focus()
    again.hidden = reduced.matches
  }
  syncMotion()
  reduced.addEventListener('change', syncMotion)
  // An immediate second tap on Talk can land on the newly visible
  // Next button. Only consume that tap, never a key or a different point.
  story.addEventListener(
    'click',
    (event) => {
      const tap = openingTap
      openingTap = undefined
      if (
        tap &&
        event.detail &&
        event.timeStamp - tap.time < 360 &&
        Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 22
      ) {
        event.preventDefault()
        event.stopPropagation()
        next.focus()
      }
    },
    true,
  )
  next.onclick = () => {
    if (story.hidden) return
    if (cursor + 1 === lines.length) return close()
    cursor++
    read()
  }
  again.onclick = () => {
    if (!story.hidden) perform()
  }
  byId('endScene').onclick = () => close()
  return {
    open(party, event) {
      if (!world || studio.hidden || !story.hidden) return
      lines = atBridge(party)
      if (!lines.length) return
      openingTap = event?.detail
        ? { time: event.timeStamp, x: event.clientX, y: event.clientY }
        : undefined
      cursor = 0
      studio.hidden = true
      story.hidden = false
      read()
      next.focus()
    },
    close,
    key(event) {
      // Finish or dismiss can return focus before keyup.
      if (
        event.repeat &&
        (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') &&
        (!story.hidden || event.target === byId('talk'))
      ) {
        event.preventDefault()
        return true
      }
      if (story.hidden) return false
      if (event.key === 'Escape') close()
      return true
    },
  }
}
