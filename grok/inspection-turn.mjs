const circle = 2 * Math.PI

// The roster turns in exact 15° or 30° steps, even when a key repeats
// before the previous turn has finished. Times use the frame clock in ms.
export function inspectionTurn() {
  let angle = 0,
    target = 0,
    start = 0,
    duration = 0
  let from,
    tangent,
    speed = 0

  function stop(value) {
    speed = duration = 0
    angle = target = value
    return angle
  }

  function sample(now, immediate = false) {
    if (!duration) return angle
    if (immediate || now >= start + duration) return stop(target)
    const t = Math.max(0, (now - start) / duration)
    const span = target - from
    // Cubic Hermite with zero arrival speed. Retain velocity on repeats
    // so holding a key never introduces a series of little stops.
    angle = from + span * t * t * (3 - 2 * t) + tangent * t * (1 - t) ** 2
    speed = ((6 * span * t + tangent * (1 - 3 * t)) * (1 - t)) / duration
    return angle
  }

  return {
    sample,
    step(amount, now, immediate = false) {
      from = sample(now)
      // Home takes the short way back to the nearest front, including
      // after multiple revolutions or an interrupted pointer drag.
      target = amount ? target + amount : Math.round(from / circle) * circle
      const span = target - from
      if (immediate || Math.abs(span) < 1e-7) return stop(target)
      start = now
      duration = 125 + 200 * Math.sqrt(Math.min(1, Math.abs(span) / Math.PI))
      // A reversal starts from rest. A shorter step must never overshoot.
      tangent = span * Math.max(0, Math.min(3, (speed * duration) / span))
    },
    drag(delta) {
      // Follow the pointer directly from the last painted angle.
      stop(angle + delta)
    },
    reset() {
      stop(0)
    },
    get moving() {
      return duration > 0
    },
  }
}
