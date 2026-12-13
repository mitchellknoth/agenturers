import { fieldOfView } from './framing.mjs'
import { performanceAt } from './actors/diction.mjs'

// The two shot uses a longer lens and gives the responder the same
// screen direction from cut to cut. In portrait, the last cut makes room for a reaction.
// The thirteen eye lines span 1.79 to 1.84 above the court. Use a
// common tripod height so changing speaker never tracks a head bob.
const level = 1.81

// Stage the speaker and listener once for the narrow two-shot. A raised
// hand or a long ponytail needs extra space between the faces.
function portraitOffsets(line) {
  if (line.trailListener) return [line.speaker === 'Pathfinder' ? 0.226 : 0.21, 0.29]
  if (line.response === 'delight') return [0.19, 0.29]
  return [0.162, 0.226]
}

// Compose for the face and the raised palm together. Leave space on
// the hand side in portrait without following the wrist as it moves.
const handFrames = {
  hear: { height: 0.756, width: 0.58, portrait: -0.071, wide: 0.066, upper: 0.16 },
  vow: { height: 0.862, width: 0.535, portrait: 0.042, wide: 0.154, upper: 0.2 },
  count: { height: 0.725, width: 0.648, portrait: 0.16, wide: 0.154, upper: 0.16 },
}

// The first vowel lights the emblem. Across the pause the eyes return
// to the viewer just before the head turns. The new thought starts when
// the captain names what they intend to do with their choice.
const choiceFrame = { height: 0.748, width: 0.634, wide: 0.131, portrait: 0.09, upper: 0.14 }
function firstSigilCue(line, main, time) {
  const ease = (t) => {
    const x = Math.max(0, Math.min(1, t))
    return x * x * (3 - 2 * x)
  }
  const rise = ease(time / (line.accent + 0.1))
  const look = 1 - ease((time - line.change + 0.21) / 0.19)
  const turn = 1 - ease((time - line.change + 0.09) / 0.41)
  const power = rise * (1 - ease((time - line.accent - 0.14) / 0.55))
  const pose = main.acting
  main.yaw = 0.155
  pose.gaze = 0.043 * look
  pose.focusYaw = 0.027 + 0.345 * turn
  pose.lower = (0.73 - 0.46 * rise) * look
  pose.turn = 0.28 * turn - 0.108
  pose.nod += 0.088 * turn * (1 - 0.55 * rise)
  pose.glint = 0.95 * power
  return {
    type: line.sigil, time, power,
    x: 0.065 + 0.106 * rise,
    y: level - 0.208 + 0.152 * rise,
    z: 0.257,
    size: 0.034 + 0.102 * rise + 0.023 * power,
  }
}

export function dialogueShot(line, other, side, facingFoe = false) {
  if (line.sigil) side = 1
  const [foreground, background] = portraitOffsets(line)
  const hands = line.sigil ? choiceFrame : line.close && handFrames[line.look]
  let previous,
    elapsed = 0
  // A listener blinks as they acknowledge the idea. Avoid closing both
  // sets of eyes during the same beat, even with a change of speaker.
  const hear = [0.235, 0.56, -0.04, 0.86]
    .map((dt) => line.accent + dt)
    .find((t) => t > 0.15 && t < line.duration - 0.15 && performanceAt(line, t).blink < 0.015)
  const sunken = line.mood === 'concern'
  return {
    pause() {
      previous = undefined
    },
    frame(now, reduced, width, height) {
      if (previous !== undefined && !reduced) elapsed += Math.max(0, now - previous) * 0.001
      previous = reduced ? undefined : now
      const focus = performanceAt(line, elapsed, reduced)
      const landscape = width / height >= 1.29
      // The ending may belong to the listener. Layer that face behind
      // the speaker on a phone while holding the established screen direction.
      const deep = !landscape && other && line.response && !line.close
      const two = other && (landscape || deep) && !line.close
      const distance = 5.4
      const drift = reduced ? 0 : Math.min(1, elapsed / line.duration)
      // Isolate one thought without crossing the line between actors.
      // Preserve room in front of the speaker on the original side.
      let span = deep
        ? Math.max(0.91, (0.735 * height) / width)
        : line.close
          ? Math.max(hands?.height ?? 0.665, ((hands?.width ?? 0.445) * height) / width)
          : two
            ? Math.max(0.85, (1.399 * height) / width)
            : Math.max(0.805, (0.55 * height) / width)
      // Keep the muzzle above the caption and make room for a reaction
      // behind it. On a short screen pull back before lowering the lens.
      const low = height < 420
      let upper = low ? 0.2 : (hands?.upper ?? (line.close ? 0.119 : 0.155))
      if (line.puppy && landscape) {
        span = Math.max(low ? 1.015 : 0.885, span)
        upper = low ? 0.247 : 0.196
      } else if (low && hands === handFrames.vow) {
        // The pledge is held lower than the other two gestures.
        span = Math.max(span, 1.013)
        upper = 0.242
      }
      const view = span * (1 - 0.042 * drift * (2 - drift))
      const center = level - view * upper
      const zoom = (distance * 2 * Math.tan((fieldOfView * Math.PI) / 360)) / view
      const closeOffset = landscape ? hands?.wide ?? 0.154 : hands?.portrait ?? 0
      const offset = deep
        ? foreground
        : two
          ? 0.333
          : line.close
            ? closeOffset
            : other
              ? 0.045
              : line.puppy ? 0.074 : 0
      const main = {
        x: -side * offset,
        z: 0,
        yaw: facingFoe ? 0.37 : other ? side * (two ? 0.43 : 0.328) : line.puppy ? side * 0.173 : 0,
        acting: {
          ...focus,
          listen: false,
          side: other || facingFoe ? side : 0,
          turn: side * (focus.turn + (two ? 0.214 : other || facingFoe ? 0.12 : 0)),
          gaze: side * (focus.gaze + (two ? 0.038 : facingFoe ? 0.039 : other ? 0.015 : 0)),
        },
      }
      // The long gauntlet would pass over the listener’s eye on the right-hand cut.
      if (deep && line.trailListener && side < 0 && line.speaker === 'Marshal') main.acting.beat *= 0.43
      // The reaction follows the first stress. An answering glance and
      // a breath share the same clock as the line, but never its vowels.
      const response = reduced
        ? 0.78
        : Math.min(1, Math.max(0, (elapsed - line.accent - 0.08) * 2.74))
      const acknowledge = response === 1 ? 0 : Math.sin(Math.PI * response)
      const listening = {
        x: side * (deep ? background : 0.405),
        z: deep ? -1.55 : -0.33,
        yaw: -side * (deep ? 0.358 : 0.559),
        acting: {
          beat: acknowledge,
          listen: true,
          side: -side,
          lower: focus.lower * 0.6,
          open: 0,
          round: 0,
          teeth: 0,
          tongue: 0,
          smile: 0.06 + focus.smile * 0.6 * response,
          brow: (sunken ? 0.57 : 0.25) * response,
          wide: focus.wide * 0.38 * response,
          gaze: -side * 0.042,
          turn: -side * 0.2,
          tilt: side * (0.055 + 0.074 * response),
          nod: 0.083 * acknowledge + 0.087 * focus.lower,
          blink: 0,
        },
      }
      if (hear && !reduced) listening.acting.blink = blink(elapsed - hear)
      if (line.response) {
        answer(listening.acting, line, response, side, reduced ? line.duration : elapsed)
      }
      if (line.puppy) {
        const look = reduced ? 1 : Math.min(1, Math.max(0, (elapsed - line.jolt - 0.14) * 2.7))
        main.acting.rescue = side
        if (deep) listening.lift = 0.15
        if (!other) {
          main.acting.turn += side * 0.11
          main.acting.gaze += side * 0.025
        }
        main.acting.lower = Math.max(main.acting.lower, look * 0.81)
        main.acting.nod += 0.077 * look
        listening.acting.lower = Math.max(listening.acting.lower, 0.44)
        listening.acting.nod += 0.062
      }
      const sigil = line.sigil && firstSigilCue(line, main, reduced ? line.duration : Math.min(elapsed, line.duration))
      const wait = elapsed - line.duration
      if (wait > 0 && !reduced) {
        linger(main.acting, wait)
        linger(listening.acting, wait)
      }
      return {
        seconds: reduced ? 0 : elapsed,
        sigil,
        two: Boolean(two),
        puppy: line.puppy && {
          side, touch: line.jolt, x: main.x + side * (two ? 0.194 : 0.157),
          time: reduced ? line.duration : Math.min(elapsed, line.duration),
        },
        replyAt: line.response === 'glow' ? line.change : undefined,
        center,
        close: line.close ? side : 0,
        distance,
        zoom,
        mark(name) {
          return name === line.speaker ? main : two && name === other ? listening : undefined
        },
      }
    },
  }
}

// A fast fold and a slower lift. Sample the clock directly so a skipped
// frame, a resize or a restored tab never plays back a queue of blinks.
function blink(delta) {
  const x = Math.max(0, 1 - Math.abs(delta) / (delta < 0 ? 0.093 : 0.152))
  return x * x * (3 - 2 * x)
}

// The reader owns the cut. Alternate small shifts of attention between
// the two performers during a hold, keeping the mouth and drape at rest.
function linger(pose, wait) {
  const t = wait % 9.36
  const a = t - (pose.listen ? 1.37 : 3.34)
  const b = t - (pose.listen ? 6.48 : 8.16)
  pose.blink = Math.max(blink(a), blink(b))
  const glance = (x) => Math.max(0, Math.min(1, (x + 0.04) * 9, (0.83 - x) * 6))
  const check = glance(a)
  pose.gaze += (pose.side || 1) * (0.016 * check - 0.011 * glance(b))
  pose.brow += (0.18 - pose.brow) * 0.22 * check
}

// A reaction can tell the other half of a line. The listener never
// borrows the speaker's jaw. Keep eyes open for the still pose.
function answer(pose, line, t, side, elapsed) {
  const { response } = line
  if (response === 'delight') {
    // Follow the animal down. Startle after the lick, then catch the
    // speaker's grin. Keeping the chin still makes this a silent laugh.
    const delay = elapsed - line.jolt
    const laugh = Math.max(0, Math.min(1, (delay - 0.16) / 0.36))
    const smile = laugh * laugh * (3 - 2 * laugh)
    pose.wide = (0.26 + 0.52 * blink(delay - 0.16)) * t - 0.82 * smile
    pose.smile = 0.04 + 0.09 * t + 0.81 * smile
    pose.brow = (0.61 - 0.36 * smile) * t
    pose.blink = Math.max(pose.blink, blink(delay - 0.56))
  } else if (response === 'glow') {
    // Follow the answering light across the ford before the cheeks lift.
    const look = Math.min(1, Math.max(0, (elapsed - line.change + 0.17) / 0.24))
    const turn = Math.min(1, Math.max(0, (elapsed - line.change - 0.05) / 0.47))
    const smile = turn * turn * (3 - 2 * turn)
    pose.lower = 0.52 * (1 - look) * t
    pose.gaze += side * (0.04 * t - 0.052 * look)
    pose.turn += side * 0.135 * t * (1 - smile)
    pose.brow = 0.72 * t - 0.31 * smile
    pose.smile = 0.05 + 0.84 * smile
    pose.wide = 0.45 * t - 0.86 * smile
    pose.nod += 0.055 * t - 0.113 * smile
  } else if (response === 'caught') {
    // Give the scout an answer with an averted look and a half smile.
    pose.gaze += side * 0.101 * t
    pose.turn += side * 0.26 * t * t
    pose.lower = 0.48 * t
    pose.nod += 0.071 * t
    pose.brow = 0.5 * t
    pose.smile = 0.84 * t
    pose.wide = -0.58 * t
  } else if (response === 'quiet') {
    pose.lower = 0.78 * t
    pose.nod += 0.091 * t
    pose.smile = 0.08 * t
    pose.brow = 0.82 * t
    pose.wide = -0.56 * t
  } else if (response === 'shelter') {
    // The captain's nod follows the guest's change of expression.
    const u = Math.max(0, Math.min(1, (elapsed - line.change - 0.14) / 0.52))
    const release = u * u * (3 - 2 * u)
    pose.lower = 0.24 * (1 - release)
    pose.nod = 0.052 * (1 - release) + 0.115 * Math.sin(Math.PI * release)
    pose.brow = 0.74 - 0.5 * release
    pose.smile = -0.18 + 0.99 * release
    pose.wide = 0.12 - 0.53 * release
  } else if (response === 'warm') {
    pose.wide = -0.36 * t
    pose.brow = 0.42 * t
    pose.smile = 0.92 * t
  }
}
