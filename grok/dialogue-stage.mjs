import { fieldOfView } from './framing.mjs'
import { performanceAt } from './actors/diction.mjs'

// The two shot uses a longer lens and gives the responder the same
// screen direction from cut to cut. In portrait, the last cut makes room for a reaction.
// The thirteen eye lines span 1.79 to 1.84 above the court. Use a
// common tripod height so changing speaker never tracks a head bob.
const level = 1.81
export function dialogueShot(line, other, side) {
  let previous,
    elapsed = 0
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
      const span = deep
        ? Math.max(0.91, (0.735 * height) / width)
        : line.close
          ? Math.max(0.665, (0.445 * height) / width)
          : two
            ? Math.max(0.85, (1.399 * height) / width)
            : Math.max(0.805, (0.55 * height) / width)
      const view = span * (1 - 0.042 * drift * (2 - drift))
      const center = level - view * (height < 420 ? 0.2 : line.close ? 0.119 : 0.155)
      const zoom = (distance * 2 * Math.tan((fieldOfView * Math.PI) / 360)) / view
      const offset = deep
        ? 0.162
        : two
          ? 0.333
          : line.close && landscape
            ? 0.154
            : other
              ? 0.045
              : 0
      const main = {
        x: -side * offset,
        z: 0,
        yaw: other ? side * (two ? 0.43 : 0.328) : 0,
        acting: {
          ...focus,
          listen: false,
          side: other ? side : 0,
          turn: side * (focus.turn + (two ? 0.214 : other ? 0.12 : 0)),
          gaze: side * (focus.gaze + (two ? 0.038 : other ? 0.015 : 0)),
        },
      }
      // The reaction follows the first stress. An answering glance and
      // a breath share the same clock as the line, but never its vowels.
      const response = reduced
        ? 0.78
        : Math.min(1, Math.max(0, (elapsed - line.accent - 0.08) * 2.74))
      const acknowledge = Math.sin(Math.PI * response)
      const listening = {
        x: side * (deep ? 0.226 : 0.405),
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
      if (line.response) answer(listening.acting, line.response, response, side)
      return {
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

// A reaction can tell the other half of a line. The listener never
// borrows the speaker's jaw. Keep the eyes open in the held final pose.
function answer(pose, response, t, side) {
  if (response === 'caught') {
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
  } else if (response === 'warm') {
    pose.wide = -0.36 * t
    pose.brow = 0.42 * t
    pose.smile = 0.92 * t
  }
}
