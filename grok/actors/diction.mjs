// Directed dialogue is sampled by time, independent of the render rate.
// A score has one group per word. Uppercase vowels take the stress.
// M/B/P close the lips, F/V tuck them, S shows teeth, L lifts the tongue.
// The quiet sounds 'd' and 't' lead into the next vowel.
const shapes = {
  // aperture, roundness, visible enamel, tongue
  ' ': [0, 0, 0, 0],
  m: [0, -0.22, 0, 0],
  f: [0.13, -0.24, 1, 0],
  s: [0.18, -0.67, 0.98, 0.03],
  l: [0.34, -0.24, 0.36, 0.93],
  n: [0.2, -0.08, 0.43, 0.55],
  d: [0.17, 0.03, 0.27, 0.12],
  t: [0.1, -0.09, 0.48, 0.26],
  a: [1, -0.1, 0.32, 0.78],
  e: [0.64, -0.68, 0.6, 0.44],
  i: [0.36, -0.93, 0.82, 0.35],
  o: [0.79, 0.68, 0.16, 0.35],
  u: [0.44, 1, 0.08, 0.22],
}

// Smile, raised brow, eye opening, cant. Keep the expression through
// a pause. The next thought starts in the eyes, before the chin moves.
export const moods = {
  alert: [-0.33, -0.91, -0.36, -0.16],
  concern: [-0.59, 0.77, 0.17, 0.39],
  wonder: [0.06, 0.97, 0.95, -0.52],
  grin: [0.98, 0.33, -0.59, 0.65],
  wry: [0.69, -0.26, -0.55, -0.75],
  kind: [0.74, 0.43, -0.16, 0.67],
}
const pace = {
  Marshal: 1.01,
  Ironwright: 1.09,
  Pathfinder: 0.92,
  Runekeeper: 1.06,
  Glasswing: 1.11,
  Watchtower: 1.12,
  Aegis: 1.02,
  Thorn: 0.88,
  Astrolabe: 1.05,
  Oathkeeper: 1.08,
  Goldveil: 0.93,
  Augur: 1.04,
  Herald: 0.91,
}

export function scoreLine(speaker, mood, text, sounds, direction = {}) {
  const keys = [],
    strokes = [],
    starts = []
  const words = text.split(/\s+/u)
  const speed = pace[speaker] ?? 1
  let t = 0,
    accent = 0
  const put = (sound, span, gain = 1) => {
    const at = t + span * 0.44
    keys.push({ at, sound, gain })
    t += span
    return at
  }
  // Hold the lips closed through a directed pause before the first word.
  if (direction.wait) put(' ', direction.wait)
  put(' ', 0.22)
  for (const [i, word] of sounds.split(' ').entries()) {
    starts.push(t)
    for (const c of word) {
      const sound = c.toLowerCase()
      const stress = sound !== c
      const vowel = 'aeiou'.includes(sound)
      const span = stress ? 0.178 : vowel ? 0.117 : sound === 'm' ? 0.103 : 0.078
      const at = put(sound, span * speed, stress || !vowel ? 1 : 0.74)
      if (stress && !accent) accent = at
      if (stress && (!strokes.length || at - strokes.at(-1) > 0.6)) strokes.push(at)
    }
    const stop = words[i].slice(-1)
    const rest = stop === '…' ? 0.48 : /[.?!]/u.test(stop) ? 0.32 : stop === ',' ? 0.19 : 0
    if (rest) {
      put(' ', 0.095)
      put(' ', rest - 0.095)
    } else t += 0.026
  }
  put(' ', 0.18)
  // Direction uses word indices. Put the eye lead ahead of the nod
  // even when a faster pilot takes over an existing line.
  const { down, to, change, jolt, gesture, hold = 0.33 } = direction
  // One sustained gesture can span several spoken stresses. The actor
  // reaches the mark on a word, then relaxes through the phrase.
  const reach = (starts[gesture] ?? accent) + 0.104
  return {
    speaker,
    mood,
    text,
    sounds,
    keys,
    accent,
    strokes,
    duration: t + 0.2,
    // A negative cue starts during the pause before the first word.
    down: down?.map((i) => (i < 0 ? 0 : (starts[i] ?? t))),
    restraint: direction.restraint ?? 1,
    look: direction.look,
    response: direction.response,
    close: direction.close,
    to,
    // The listener samples these times even on a held pose. A missing or
    // shortened cue should follow the first stress, never deform a face with NaN.
    change: starts[change] ?? (to || direction.response === 'glow' ? accent : undefined),
    jolt: starts[jolt] ?? (direction.response === 'delight' ? accent : undefined),
    reach,
    hold,
  }
}
const ramp = (t, a, b) => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
const pulse = (t, at, width) => Math.exp(-(((t - at) / width) ** 2))

export function performanceAt(line, seconds, still = false) {
  const { keys, duration, accent, mood, strokes } = line
  const t = still ? duration : Math.max(0, seconds)
  let j = 1
  while (j + 1 < keys.length && t > keys[j].at) j++
  const left = keys[j - 1],
    right = keys[j]
  // Give bilabial closure a short plateau. Cheeks anticipate a rounded
  // vowel a little sooner than the jaw reaches its widest point.
  const mix = (n, advance = 0) => {
    const a = shapes[left.sound][n],
      b = shapes[right.sound][n]
    const k = ramp(
      t + advance,
      left.at + (left.sound === 'm' ? 0.019 : 0),
      right.at - (right.sound === 'm' ? 0.018 : 0),
    )
    const lo = a * (n === 0 ? left.gain : 1),
      hi = b * (n === 0 ? right.gain : 1)
    return lo + (hi - lo) * k
  }
  const attack = ramp(t, 0, 0.255)
  const emphasis = pulse(t, accent + 0.065, 0.135)
  const reply = strokes.length > 1 ? pulse(t, strokes.at(-1) + 0.067, 0.184) : 0
  // Let the brows give away a new thought before the cheeks and chin
  // follow it. Mouth shapes keep the word clock through the transition.
  const thought = line.to ? t - line.change : -1
  const brows = ramp(thought, -0.26, 0.2)
  const eyes = ramp(thought, -0.2, 0.33)
  const take = ramp(thought, -0.15, 0.48)
  const glance = (now) =>
    line.down
      ? ramp(now, line.down[0] - 0.16, line.down[0] + 0.04) *
        (1 - ramp(now, line.down[1] - 0.13, line.down[1] + 0.21))
      : 0
  const jolt = line.jolt ? pulse(t, line.jolt + 0.031, 0.153) : 0
  const second = strokes[1] ?? duration * 0.52
  // Leave a question open. A smiling eye already closes on the laugh.
  const flick = mood === 'grin' || line.to === 'grin' ? 0 : pulse(t, second - 0.18, 0.084)
  const question = line.text.endsWith('?')
  const finish = ramp(t, duration - 0.85, duration - 0.38)
  const beat = 0.52 + 0.48 * attack - 0.23 * finish + 0.1 * emphasis
  const from = moods[mood], to = moods[line.to] ?? from
  const blend = (i, amount) => from[i] + (to[i] - from[i]) * amount
  const smile = blend(0, take), brow = blend(1, brows), wide = blend(2, eyes), tilt = blend(3, take)
  const eyeLead = 1 - ramp(t, 0.055, 0.265)
  const aside = pulse(t, second - 0.05, 0.23)
  // Close on the laugh itself. Respect an explicit cue (e.g. the puppy)
  // and let a grin that gives way to worry drop the old smile entirely.
  const laugh = line.to === 'grin' ? Math.min(line.change + 0.24, duration - 0.35) : second + 0.44
  const smileEyes =
    !still && (mood === 'grin' || line.to === 'grin')
      ? pulse(t, line.jolt ?? laugh, 0.203) * (line.to === 'grin' ? 1 : 1 - take)
      : 0
  const { reach, hold } = line
  const strength = still
    ? 0
    : ramp(t, Math.max(0, reach - 0.48), reach) *
      (1 - ramp(t, reach + hold * 0.25, Math.min(duration, reach + hold + 0.46)))
  const bound = (value) => Math.max(-1, Math.min(1, value))
  const pose = {
    open: mix(0),
    round: mix(1, 0.021),
    teeth: mix(2),
    tongue: mix(3),
    smile: bound(smile * beat + 0.115 * reply),
    brow: bound(brow * beat + (question ? 0.24 : 0) * finish + 0.125 * reply),
    lower: glance(t),
    beat: strength * line.restraint,
    wide: wide * beat - 0.18 * smileEyes,
    gaze: 0.012 * eyeLead - 0.026 * aside,
    nod:
      0.059 * emphasis -
      0.041 * pulse(t, accent - 0.12, 0.12) +
      0.066 * reply +
      finish * (question ? -0.055 : 0.023) +
      0.139 * glance(t - 0.106) -
      0.112 * jolt,
    tilt: tilt * (0.05 + 0.072 * attack - 0.041 * finish) + 0.041 * reply + 0.087 * jolt,
    turn: -0.105 * eyeLead - 0.089 * pulse(t, second + 0.12, 0.25) - 0.079 * glance(t - 0.127),
    blink: still ? 0 : Math.max(0.94 * flick, Math.min(1, 1.33 * smileEyes)),
  }
  if (line.look) directLook(pose, line, t, still)
  return pose
}

// Line-specific eye lines, keyed to the same word marks as the delivery.
// Only the expression changes. Lip closures and cut times stay on the score.
function directLook(pose, line, t, still) {
  const { accent, change, reach, duration } = line
  if (line.look === 'shelter') {
    // Check on the other traveler, then meet their eyes. Hold the
    // last expression beyond the last syllable, even on a paused cut.
    const check = ramp(t, 0.06, 0.26) * (1 - ramp(t, change - 0.29, change + 0.02))
    const share = ramp(t, change - 0.06, change + 0.38)
    pose.gaze = 0.026 * share - 0.031 * check
    pose.lower = 0.38 * check
    pose.turn = -0.104 * (1 - share) + 0.054 * share
    pose.nod += 0.076 * check - 0.052 * share
    pose.blink = still ? 0 : pulse(t, change - 0.18, 0.09)
    pose.brow += 0.25 * check
    pose.wide += 0.23 * share
  } else if (line.look === 'flare') {
    // Pick up a spark with the eyes first, then point the chin at it.
    const sweep = ramp(t, 0.034, 0.154)
    const lift = ramp(t, 0.15, 0.37)
    const focus = ramp(t, change, change + 0.22)
    pose.glint = sweep * (1 - ramp(t, accent + 0.08, accent + 0.35))
    // The staged eyeline already aims toward the foe. Leave a strip
    // of iris under the lid even at peak surprise.
    pose.gaze = -0.052 + 0.049 * sweep - 0.02 * focus
    pose.wide = Math.min(0.92, pose.wide + 0.19 * pose.glint)
    pose.turn = -0.167 + 0.215 * lift - 0.073 * focus
    pose.nod -= 0.049 * lift
  } else if (line.look === 'avert') {
    // Thorn looks away before the excuse, checks the listener on "duck"
    // and keeps one corner of the mouth up, with the chin still tucked.
    const away = ramp(t, 0.09, 0.20) * (1 - ramp(t, accent + 0.14, accent + 0.25))
    const tuck = ramp(t, 0.23, 0.47) * (1 - ramp(t, accent + 0.30, duration - 0.32))
    const admit = ramp(t, change, accent + 0.48)
    pose.gaze = -0.094 * away - 0.019 * admit
    pose.lower = 0.86 * away + 0.18 * admit
    pose.turn = -0.055 - 0.19 * tuck
    pose.nod = 0.028 + 0.091 * tuck + 0.036 * admit
    pose.tilt = -0.02 - 0.084 * admit
    pose.smile = -0.32 + 0.48 * admit
    pose.fluster = ramp(t, 0.38, accent + 0.34) * (1 - 0.38 * ramp(t, accent + 0.62, duration))
    pose.brow = 0.64 + 0.29 * away - 0.15 * admit
    pose.wide = 0.18 - 0.31 * tuck - 0.22 * admit
    pose.blink = still ? 0 : pulse(t, accent - 0.165, 0.088)
  } else if (line.look === 'notice') {
    // The eyes catch the glint first, then the chin. Let the viewer see
    // the instant of recognition before her eyes shut on the smile.
    const spot = ramp(t, 0.055, 0.15) * (1 - ramp(t, change, change + 0.15))
    const follow = ramp(t, 0.18, accent + 0.12) * (1 - ramp(t, change + 0.1, change + 0.5))
    pose.gaze = 0.036 * spot - 0.021
    pose.glint = spot * 0.98
    pose.lower = 0.51 * spot
    pose.turn = -0.12 + 0.161 * follow
    pose.nod = 0.128 * follow - 0.044 * pose.blink
    pose.tilt = 0.092 * follow + 0.056 * pose.smile
    pose.brow = -0.24 + 0.81 * spot + 0.29 * pose.smile
    pose.wide += 0.73 * spot
  } else if (line.look === 'hold') {
    // Marshal waits until the signal to dip his chin.
    const signal = ramp(t, change, reach) * (1 - 0.54 * ramp(t, reach, duration - 0.2))
    pose.turn = -0.176
    pose.gaze = -0.045
    pose.nod = -0.031 + 0.097 * signal
    pose.tilt = -0.014
    pose.brow = -0.21 - 0.59 * signal
    pose.wide = -0.08 - 0.35 * signal
    pose.smile = -0.15
    pose.blink = 0
  } else if (line.look === 'hear' || line.look === 'vow' || line.look === 'count') {
    // A hand arrives with one thought and relaxes after the last word.
    // Stagger the forearm without playing an animation on a separate clock.
    const at = change ?? reach
    const lift = (offset) => ramp(t, at - 0.78 + offset, at + offset) *
      (1 - ramp(t, duration - 0.83 + offset, duration - 0.15 + offset))
    pose.raise = lift(0)
    pose.curl = lift(line.look === 'hear' ? 0.018 : 0.079)
    if (line.look === 'hear') {
      const sound = ramp(t, accent - 0.06, accent + 0.07) *
        (1 - ramp(t, at + 0.39, at + 0.77))
      pose.turn = -0.24 * lift(-0.05)
      pose.gaze = -0.071 * sound
      pose.tilt = 0.097 * pose.raise
      pose.brow += 0.46 * pose.raise
      pose.wide += 0.65 * sound
      pose.blink = still ? 0 : pulse(t, at + 0.63, 0.088)
    } else if (line.look === 'vow') {
      pose.blink = still ? 0 : pulse(t, reach - 0.28, 0.122)
      pose.lower = 0.58 * pulse(t, reach - 0.32, 0.24)
      pose.nod += 0.086 * pulse(t, reach - 0.19, 0.22)
      pose.gaze = -0.041
    } else {
      pose.lower = 0.95 * lift(-0.15)
      pose.gaze = -0.037 + 0.056 * lift(-0.18)
      pose.nod = 0.176 * pose.raise
      pose.turn = 0.074 * pose.raise
      pose.smile += 0.22 * ramp(t, at + 0.39, duration - 0.35)
    }
  }
}
