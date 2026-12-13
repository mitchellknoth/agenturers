import { battleReadings, readingGroup } from './battle-scenes.mjs'
import { atBridge } from './dialogue.mjs'
import { storyAtRest, stillAtStory } from './trail-stories.mjs'
import './dialogue.css'

// Use the names on the currently rendered stage. A local label, prompt
// or watch payload can never become a spoken line.
export function storyPanel(world, shieldRoadTransition) {
  const byId = (id) => document.getElementById(id)
  const studio = byId('studio'),
    story = byId('story')
  const swap = byId('switchLines')
  const next = byId('nextLine'),
    again = byId('repeatLine'),
    play = byId('playStory')
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  let visit,
    openingTap,
    lastTap,
    lines = [],
    bridge,
    cursor = 0
  let playing = false
  function autoplay(on) {
    playing = on
    play.textContent = on ? 'Stop' : 'Play all'
    play.title = on ? 'Stop after this line' : 'Play every line from the beginning'
    play.toggleAttribute('data-playing', on)
  }
  function advance(seconds) {
    if (!playing || story.hidden || seconds < lines[cursor].duration + 0.48) return false
    // Keep the last pose and wait for an explicit Finish. Returning to a
    // live road automatically could put movement under the next tap.
    if (cursor + 1 === lines.length) {
      autoplay(false)
      return false
    }
    cursor++
    read()
    return true
  }
  function perform() {
    const line = lines[cursor]
    // Cut back to the person being addressed, even if the one before
    // them has left the shot. A solo speaker looks into the camera.
    const partner = line.trailListener ?? lines[cursor - 1]?.speaker ?? lines[1]?.speaker
    const ready = world.dialogue(
      line,
      partner === line.speaker ? undefined : partner,
      !bridge && cursor % 2 ? -1 : 1,
      visit?.play,
      advance,
    )
    // The final exchange can outlast a snapshot that already shows the field.
    if (!ready) close()
  }
  function read() {
    story.classList.toggle('reading', Boolean(bridge))
    swap.hidden = Boolean(visit)
    swap.textContent = bridge ? '‹ Story' : 'Battle lines'
    byId('sceneName').textContent = bridge
      ? readingGroup(cursor) + lines[cursor].reading
      : visit?.play.title ?? 'Under the Bridge'
    byId('speaker').textContent = lines[cursor].speaker
    byId('words').textContent = lines[cursor].text
    byId('lineNumber').textContent = cursor + 1 + ' / ' + lines.length
    next.firstElementChild.textContent = cursor === lines.length - 1 ? 'Finish' : 'Next'
    perform()
  }
  function close(focus = true, event) {
    if (story.hidden) return
    // A poll or connection alert can expose the road between taps on
    // Next. Carry over that tap without extending its original window.
    if (event) shieldRoadTransition(event)
    else if (visit && lastTap) shieldRoadTransition(lastTap, lastTap.timeStamp)
    autoplay(false)
    lastTap = openingTap = undefined
    lines = []
    bridge = undefined
    swap.hidden = true
    story.hidden = true
    const back = byId(visit ? 'company' : 'talk')
    if (visit) {
      byId('realm').classList.remove('telling')
      byId('game').inert = false
      visit = undefined
    } else studio.hidden = false
    world.dialogue(null)
    if (focus) back.focus()
  }
  function begin(event, take) {
    openingTap = lastTap = event?.detail ? event : undefined
    cursor = 0
    if (take !== undefined) showReadings(take)
    story.hidden = false
    read()
    if (!story.hidden) next.focus()
  }
  function syncMotion() {
    if (reduced.matches) {
      autoplay(false)
      if (!story.hidden && [again, play].includes(document.activeElement)) next.focus()
    }
    play.hidden = again.hidden = reduced.matches
  }
  syncMotion()
  reduced.addEventListener('change', syncMotion)
  // An immediate second tap on Talk can land on the newly visible
  // Next button. Only consume that tap, never a key or a different point.
  story.addEventListener(
    'click',
    (event) => {
      lastTap = event.detail ? event : undefined
      const tap = openingTap
      openingTap = undefined
      if (
        tap &&
        event.detail &&
        event.timeStamp - tap.timeStamp < 360 &&
        Math.hypot(event.clientX - tap.clientX, event.clientY - tap.clientY) < 22
      ) {
        event.preventDefault()
        event.stopPropagation()
        next.focus()
      }
    },
    true,
  )
  function showReadings(index) {
    const takes = battleReadings(lines[0].speaker)
    if (!takes[index]) return
    bridge = { lines, cursor }
    cursor = index
    lines = takes
  }
  // Return to the exact bridge line, even when its partner was speaking.
  // The selected pilot stays the lead for all six battle readings.
  swap.onclick = event => {
    if (visit || story.hidden) return
    autoplay(false)
    if (bridge) {
      lines = bridge.lines
      cursor = bridge.cursor
      bridge = undefined
    } else showReadings(0)
    openingTap = event.detail ? event : undefined
    read()
    if (!story.hidden) next.focus()
  }
  function dismiss(event) {
    close(true, event)
  }
  // A cut may turn Next into Finish or Stop into Play all while a finger
  // or the space bar is still down. The original command has already been
  // satisfied in that case. Clicks from assistive tools need no prior press.
  function onPress(button, command, activate) {
    let pointer, key
    button.onpointerdown = (event) => {
      if (event.isPrimary && event.button === 0) pointer = command()
    }
    button.onpointercancel = () => { pointer = undefined }
    button.onkeydown = (event) => {
      if (!event.repeat && event.key === ' ') key = command()
    }
    button.onblur = () => { key = undefined }
    button.onclick = (event) => {
      const requested = event.detail ? pointer : key
      if (event.detail) pointer = undefined
      else key = undefined
      if (requested !== undefined && requested !== command()) return autoplay(false)
      activate(event)
    }
  }
  onPress(next, () => lines[cursor], (event) => {
    if (story.hidden) return
    autoplay(false)
    if (cursor + 1 === lines.length) return dismiss(event)
    cursor++
    read()
  })
  again.onclick = () => {
    autoplay(false)
    if (!story.hidden) perform()
  }
  onPress(play, () => playing, () => {
    if (story.hidden || reduced.matches) return
    autoplay(!playing)
    if (playing) {
      cursor = 0
      read()
    }
  })
  byId('endScene').onclick = dismiss
  return {
    open(party, event, take) {
      if (!world || studio.hidden || !story.hidden) return
      lines = atBridge(party)
      if (!lines.length) return
      studio.hidden = true
      begin(event, take)
    },
    enter(s, event, play = storyAtRest(s)) {
      if (!world || !story.hidden || !play) return
      visit = { play, captain: s.self.id, rev: s.self.rev }
      lines = play.lines
      byId('realm').classList.add('telling')
      byId('game').inert = true
      begin(event)
    },
    observe(s) {
      // A live watch can leave the scene between two lines. Never
      // hold an encounter or a new formation behind the captions.
      if (
        visit &&
        (!stillAtStory(s, visit.play) || s.self.id !== visit.captain || s.self.rev !== visit.rev)
      )
        close()
    },
    get visiting() {
      return !!visit
    },
    close,
    key(event) {
      lastTap = undefined
      // Finish or dismiss can return focus before keyup.
      if (
        event.repeat &&
        (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') &&
        (!story.hidden || event.target === byId('talk') || event.target === byId('company'))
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
