import { onPress } from './press.mjs'
import { battleScenes, findScene } from './battle-index.mjs'
import { storyboard } from './battle-scenes.mjs'
import { styles } from './pilot-lines.mjs'
import './theater.css'
import { sequence } from './replay.mjs'
import { byline } from './decisions.mjs'
import { fieldJournal } from './journal.mjs'

const $ = (id) => document.getElementById(id)
const motion = matchMedia('(prefers-reduced-motion:reduce)')

function validState({ x, z, hp, xp, level }) {
  return [x, z, hp, xp, level].every(Number.isFinite)
}

// Only the watch transport can open the theater. Keep the live snapshot
// separate so delayed polls cannot rewrite the action under the playhead.
export function theater(world, paint, request, resume, notice) {
  const realm = $('realm'),
    seek = $('seek'),
    recent = $('recentScene'),
    play = $('play')
  let launcher
  let recording, position, running, elapsed, shot, impact, frame, startTime, last
  let pending, timeout, journal, captainName, actions
  const simple = () => !world || motion.matches

  function reset() {
    pending?.recent?.abort()
    clearTimeout(timeout)
    cancelAnimationFrame(frame)
    recent.disabled = false
    recent.removeAttribute('aria-busy')
    $('replay').disabled = false
    $('replay').textContent = 'Replay'
    pending = null
    if (!recording) return
    if ($('journal').open) $('journal').close()
    $('journalSteps').replaceChildren()
    $('playScene').onclick = null
    $('chooseScene').replaceChildren()
    journal = actions = null
    captainName = null
    recording = null
    realm.classList.remove('history', 'dramatizing', 'speaking')
    $('cinema').hidden = true
    $('leaveScene').hidden = true
    $('experience').disabled = $('map').disabled = $('sigils').disabled = false
    world?.resetScene(false)
  }
  function unavailable() {
    reset()
    notice('Replay unavailable. Try again in a moment.')
  }
  $('replay').onclick = () => load()
  recent.onclick = () => {
    if (pending || recording) return
    if (!world) return notice($('replay').hidden ? 'Scenes need WebGL. Watching live.' :
      'Scenes need WebGL. Open Replay for the recorded turns.')
    recent.focus({ preventScroll: true })
    load(null, true)
  }
  // Tab, another dialog or Escape withdraws the invitation to switch views.
  recent.onblur = () => {
    if (pending?.recent) reset()
  }
  async function load(range, latest = false) {
    if (pending || recording) return
    const key = (pending = { recent: latest ? new AbortController() : null })
    if (latest) recent.setAttribute('aria-busy', 'true')
    else recent.disabled = true
    $('replay').disabled = true
    if (!latest) $('replay').textContent = 'Loading…'
    timeout = setTimeout(unavailable, 10000)
    let data
    try {
      data = await request(key.recent?.signal)
    } catch {
      if (pending === key) unavailable()
      return
    }
    if (pending !== key) return
    reset()
    if (latest) {
      const { self, replay } = data
      // Private actions can leave gaps, but the public rows must be ordered
      // and belong to the current 24-command window.
      if (!Number.isSafeInteger(self.rev) || !Array.isArray(replay) || replay.length > 24)
        return unavailable()
      let rev = Math.max(0, self.rev - 24)
      for (const row of replay) {
        if (!Number.isSafeInteger(row?.before?.rev) || row.before.rev < rev ||
            row.after?.rev !== row.before.rev + 1 || row.after.rev > self.rev ||
            ![row.before, row.after].every(validState)) return unavailable()
        rev = row.after.rev
      }
      try {
        const part = battleScenes(replay, self).at(-1)
        if (!part) return notice('No recent scene here. For linked turns, watch the captain.')
        return start(data, part, recent)
      } catch {
        unavailable()
        resume()
        world.presentCut()
        recent.focus({ preventScroll: true })
        return
      }
    }
    if (range) return openScene(data, range)
    if (!data?.replay?.length) {
      notice('No recorded actions yet. New moves will appear here.')
      return
    }
    start(data)
  }
  function start(data, part, source = $('replay')) {
    launcher = source
    if ($('panel').open) $('panel').close()
    $('notice').hidden = true
    // The fighter can be a guest. All health and experience here belong to the captain.
    captainName = data.self.name
    actions = sequence(data.self, data.replay)
    for (const [i, step] of actions.entries()) step.source = byline(data.replay[i])
    select(part ? storyboard(part, data.replay, actions, data.self) : actions)
    journal = fieldJournal(data, actions, (i) => {
      show(i, false, true)
      $('openJournal').focus({ preventScroll: true })
    }, world && ((reel) => {
      select(reel)
      show(0, !simple(), true)
      play.focus({ preventScroll: true })
    }))
    realm.classList.add('history')
    $('cinema').hidden = false
    $('experience').disabled = $('map').disabled = $('sigils').disabled = true
    show(0, !simple(), true)
    play.focus({ preventScroll: true })
  }
  function select(list) {
    recording = list
    const scene = list !== actions
    realm.classList.toggle('dramatizing', scene)
    $('replayMode').textContent = scene ? 'Scene' : 'Replay'
    $('openJournal').hidden = scene
    $('leaveScene').hidden = !scene
    seek.max = recording.length
    seek.setAttribute('aria-label', scene ? 'Scene shot' : 'Recorded action')
  }
  function playCommand() {
    const ended = position === recording.length - 1 && elapsed >= shot.duration
    return running ? 'Pause' : ended ? 'Again' : 'Play'
  }
  function controls() {
    play.textContent = playCommand()
    $('back').disabled = position === 0
    $('advance').disabled = position === recording.length - 1
    $('count').textContent = position + 1 + ' / ' + recording.length
    const cue = shot.delivery ? 'Scripted · ' + styles[shot.delivery] : 'Scripted dialogue'
    $('sceneSlate').textContent = shot.line ? cue + ' · ' + $('count').textContent : ''
    seek.value = position + 1
    seek.setAttribute(
      'aria-valuetext',
      [position + 1 + ' of ' + recording.length, shot.source, shot.summary].filter(Boolean).join(' · '),
    )
  }
  function result() {
    impact = true
    paint(shot.end, captainName)
    $('caption').textContent = shot.summary
    if (!simple() && shot.end.self.name === captainName && shot.end.self.level > shot.start.self.level)
      world.cue('level')
  }
  function contact(id) {
    const foe = shot.start.enemies[0]
    if (id === foe.id && shot.events.length > 1) {
      $('caption').textContent = shot.outgoing
      return
    }
    world.setWorld(shot.end, foe.id, [])
    result()
  }
  function show(index, autoplay, cut) {
    cancelAnimationFrame(frame)
    const fromLine = shot?.line
    position = index
    shot = recording[index]
    realm.classList.toggle('speaking', Boolean(shot.line))
    $('sceneMove').textContent = shot.context ?? ''
    $('sceneGain').textContent = shot.lesson || shot.gain || ''
    running = autoplay
    elapsed = 0
    impact = false
    const foe = shot.start.enemies[0]
    if (cut || shot.revive || fromLine || shot.line) world?.resetScene(true)
    world?.freeze(false)
    world?.setWorld(shot.start, foe?.id, [])
    if (shot.line) {
      impact = true
      world.replayLine(shot.line, shot.partner)
      paint(shot.start, captainName)
      $('subject').textContent = 'Scripted dialogue'
      $('decision').textContent = shot.line.speaker
      $('caption').textContent = shot.line.text
    } else beginMove(foe)
    controls()
    world?.presentCut()
    startTime = world?.time
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  function beginMove(foe) {
    if (shot.look) world?.aim(shot.look)
    // A counter consumes Guard at contact, not at the start of the hero's swing.
    const exchange = shot.impact && !simple()
    if (exchange) world.setWorld(shot.start, foe.id, shot.events, contact)
    else world?.setWorld(shot.end, foe?.id, shot.events)
    $('subject').textContent = foe ? foe.name + ' · Lv ' + foe.level : ''
    $('decision').textContent = shot.source
    if (!exchange) result()
    else {
      paint(shot.start, captainName)
      $('caption').textContent = shot.opening || (shot.events[0].action === 'mark' ? 'Mark' : 'Strike')
    }
  }
  function tick(now) {
    // Match the pose clock on slow devices. Static frames have no render loop.
    if (!document.hidden)
      elapsed = simple() ? elapsed + Math.min(0.1, (now - last) / 1000) : world.time - startTime
    last = now
    // A preference change can drain the effects queue without a moving hit.
    if (!impact && (simple() || elapsed >= shot.duration)) contact()
    if (elapsed >= shot.duration) {
      if (running && position + 1 < recording.length) {
        show(position + 1, true, false)
        return
      }
      elapsed = shot.duration
      running = false
      controls()
      return
    }
    frame = requestAnimationFrame(tick)
  }
  // An automatic finish has already satisfied a held Pause. Again needs
  // a fresh activation, including when a manually selected shot runs out.
  onPress(play, playCommand, () => {
    cancelAnimationFrame(frame)
    if (!running && elapsed >= shot.duration) {
      const next = (position + 1) % recording.length
      show(next, true, next === 0)
      return
    }
    running = !running
    world?.freeze(!running)
    last = performance.now()
    if (running) frame = requestAnimationFrame(tick)
    controls()
  })
  $('leaveScene').onclick = () => {
    if (!actions || recording === actions) return
    const index = shot.index
    select(actions)
    show(index, false, true)
    $('openJournal').focus({ preventScroll: true })
  }
  $('back').onclick = () => show(position - 1, false, true)
  onPress($('advance'), () => shot, () => show(position + 1, false, true), () => {
    // The scene advanced under the press. Let that shot finish its own
    // animation, just as if it had been selected with the arrow.
    running = false
    controls()
  })
  $('cinema').addEventListener('keydown', (e) => {
    if (e.repeat && e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' '))
      e.preventDefault()
  })
  $('openJournal').onclick = () => {
    if (!journal || $('journal').open) return
    // A single step animates to contact even without autoplay. Both clocks
    // must stop while the viewer reads the journal, including a manual step.
    cancelAnimationFrame(frame)
    world?.freeze(true)
    running = false
    controls()
    journal(position)
  }
  $('closeJournal').onclick = () => $('journal').close()
  seek.oninput = () => show(Number(seek.value) - 1, false, true)
  $('live').onclick = () => {
    reset()
    resume()
    world?.presentCut()
    launcher.focus({ preventScroll: true })
  }
  document.addEventListener('keydown', (e) => {
    if (pending?.recent && e.key === 'Escape') reset()
    if (recording && e.key === 'Escape' && !e.repeat && !$('journal').open)
      $(recording === actions ? 'live' : 'leaveScene').click()
  })
  function openScene(data, range) {
    if (pending || recording) return
    const part = findScene(data.replay, range, data.self)
    if (!part) return notice('These turns are no longer in the replay. Watching live.')
    if (!world) return notice('Scenes need WebGL. Open Replay for the recorded turns.')
    start(data, part)
  }
  return {
    reset,
    cancelRecent() {
      if (!pending?.recent) return
      reset()
      notice('Different captain. Scene canceled.')
    },
    openScene,
    changeScene(range) {
      if (recording) $('live').click()
      else reset()
      if (range) load(range)
    },
    get active() {
      return Boolean(recording)
    },
  }
}
