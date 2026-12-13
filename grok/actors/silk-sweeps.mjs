// Longitude at the tip, tip latitude, curl and ridge relief. The swept sections
// leave the same part at different latitudes and turn over the head in depth.
const cuts = {
  pathfinder: {
    part: 0.43,
    lift: 0.045,
    twist: 0.93,
    locks: [
      [-0.67, 1.55, -0.29, 0.26],
      [-1.04, 1.78, -0.32, 0.25],
      [-1.4, 2.05, 0.15, 0.19],
      [0.36, 1.47, 0.19, 0.18],
      [0.77, 1.59, -0.19, 0.24],
      [1.19, 1.96, 0.15, 0.24],
      [1.78, 2.23, -0.16, 0.18],
    ],
  },
  runekeeper: {
    part: -0.12,
    lift: 0.032,
    twist: 0.48,
    locks: [
      [-0.21, 1.6, -0.13, 0.2],
      [-0.58, 1.48, 0.12, 0.23],
      [-0.95, 1.77, -0.17, 0.22],
      [-1.27, 2.06, 0.18, 0.2],
      [0.19, 1.54, 0.12, 0.2],
      [0.54, 1.49, -0.18, 0.23],
      [0.97, 1.73, 0.15, 0.24],
      [1.37, 2.12, -0.18, 0.19],
    ],
  },
  glasswing: {
    part: 0.86,
    lift: 0.056,
    twist: 1.23,
    locks: [
      [0.48, 1.34, -0.15, 0.26],
      [0.06, 1.37, -0.27, 0.27],
      [-0.44, 1.63, -0.38, 0.3],
      [-0.81, 1.55, -0.23, 0.23],
      [-1.29, 1.98, 0.2, 0.24],
      [1.28, 1.8, -0.16, 0.2],
      [1.73, 2.17, 0.22, 0.19],
    ],
  },
  goldveil: {
    part: -0.68,
    lift: 0.045,
    twist: 0.95,
    locks: [
      [-0.96, 1.6, -0.16, 0.2],
      [-1.37, 2.13, 0.2, 0.24],
      [-0.37, 1.39, 0.14, 0.25],
      [0.07, 1.39, 0.28, 0.26],
      [0.53, 1.65, -0.27, 0.27],
      [0.96, 1.78, 0.24, 0.24],
      [1.38, 2.12, -0.22, 0.21],
    ],
  },
  marshal: {
    part: 0.06,
    lift: 0.052,
    twist: 0.77,
    locks: [
      [-0.37, 1.49, 0.23, 0.25],
      [-0.78, 1.68, -0.25, 0.26],
      [-1.21, 2.04, 0.19, 0.23],
      [0.43, 1.48, -0.18, 0.25],
      [0.85, 1.69, 0.29, 0.25],
      [1.29, 1.98, -0.18, 0.2],
    ],
  },
  ironwright: {
    part: 1.06,
    lift: 0.065,
    twist: 1.2,
    locks: [
      [0.56, 1.19, -0.17, 0.23],
      [0.03, 1.39, -0.24, 0.28],
      [-0.43, 1.53, -0.33, 0.27],
      [-0.88, 1.68, -0.22, 0.25],
      [-1.31, 1.79, 0.16, 0.2],
      [-1.83, 1.67, -0.13, 0.17],
    ],
  },
}
const pi = Math.PI
export function silkSweeps(brush, head, alias) {
  const cut = cuts[alias]
  if (!cut) return false
  // One continuous cap from whorl to temples. Adjacent sections share
  // both edges until the forehead; farther down, the fitted lining shows
  // through the taper instead of two rows of plates intersecting.
  const locks = [...cut.locks].sort((a, b) => a[0] - b[0])
  locks.unshift([-2.65, 2.36, -0.08, 0.2], [-2.12, 2.25, 0.15, 0.2])
  locks.push([2.24, 2.31, 0.13, 0.2], [2.81, 2.44, -0.13, 0.2])
  const count = locks.length
  const whorl = 0.036 * Math.sin(cut.part)
  for (let k = 0; k < count; k++) {
    const [tip, end, curl, width] = locks[k]
    const left = (tip + (k ? locks[k - 1][0] : locks[count - 1][0] - 2 * pi)) / 2
    const right = (tip + (k < count - 1 ? locks[k + 1][0] : locks[0][0] + 2 * pi)) / 2
    const clockwise = Math.tanh((tip - cut.part) * 3)
    function point(u, t) {
      const arch = Math.sin(pi * t),
        q = 1 - t
      const release = 0.61 + 0.07 * Math.sin(2.61 * k)
      const free = Math.max(0, (t - release) / (1 - release))
      const span = left + (right - left) * u
      const gather = free * free * (3 - 2 * free)
      const a = span + (tip - span) * gather
      // Apply the same angular flow at shared boundaries to keep the
      // underlying scalp sealed. Twist and lift only diverge below the part.
      const sweep = Math.tanh(2.8 * Math.sin(a - cut.part))
      const longitude =
        a -
        sweep * cut.twist * 0.83 * q +
        cut.twist * 0.3 * sweep * arch +
        curl * 0.91 * free * Math.sin(1.47 * pi * free) +
        clockwise * 0.14 * gather
      const lat =
        t * (1.57 + 0.69 * (1 - Math.cos(a)) * 0.5) + gather * (end - 1.57 - 0.69 * (1 - Math.cos(a)) * 0.5)
      const volume = cut.lift * (0.5 + 0.4 * Math.sin(a - cut.part)) * arch
      const ridge = width * 0.049 * Math.sin(pi * u) * arch
      const radius = 0.224 + volume + ridge
      const x = radius * Math.sin(lat) * Math.sin(longitude) + whorl * q * q
      const y = 0.108 + (0.279 + volume * 0.7 + ridge) * Math.cos(lat)
      const z = -0.006 + (0.228 + volume + ridge) * Math.sin(lat) * Math.cos(longitude)
      const quiff =
        alias === 'ironwright'
          ? 0.07 * Math.exp(-(((x + 0.045) / 0.145) ** 2 + ((z - 0.065) / 0.16) ** 2)) * q
          : 0
      return [x - quiff * 0.33, y + quiff, z]
    }
    brush.grid(head, 5, 20, point, 1, 1 + 0.048 * Math.sin(k * 2.4), 310 + k)
    if (Math.abs(tip) < 2.3) {
      for (const [start, step, edge, offset] of [
        [0.5, 0.48, 0.7, 0.016],
        [0.68, 0.29, 0.24, -0.01],
      ]) {
        brush.grid(
          head,
          2,
          12,
          (u, t) => {
            const along = start + step * t
            const p = point(edge + (u - 0.5) * 0.36 * Math.sin(pi * t), along)
            const peel = t * t * (3 - 2 * t)
            p[0] += clockwise * offset * peel
            p[1] -= (0.012 + 0.019 * (k % 3)) * peel
            p[2] += 0.004 * Math.sin(pi * t) + 0.004 * peel
            return p
          },
          1,
          1.05,
          330 + k,
        )
      }
    }
  }
  return true
}

// A turned temple section narrows into a loose jaw-length hook. Its two
// edges travel along a different radius so it reads in profile as well.
export function templeFalls(brush, head, alias) {
  cheekLocks(brush, head, alias)
  const pair = {
    pathfinder: [
      [1, 0.034, -0.105, 0.041],
      [-1, 0.021, -0.044, 0.018],
    ],
    glasswing: [
      [-1, 0.034, -0.16, 0.035],
      [1, 0.019, -0.076, 0.016],
    ],
    goldveil: [
      [1, 0.035, -0.139, 0.051],
      [-1, 0.021, -0.069, 0.03],
    ],
    runekeeper: [
      [-1, 0.024, -0.083, 0.033],
      [1, 0.019, -0.058, 0.025],
    ],
  }[alias]
  if (!pair) return
  for (const [side, width, tip, turn] of pair) {
    // Turn a broad root on its edge as it falls; its visible width
    // changes continuously between the cheek and profile cameras.
    const scout = alias === 'pathfinder'
    const leaf = (u, t, peel = 0) => {
      const v = 1 - t, arch = Math.sin(pi * t)
      const curl = Math.sin(t * pi * 1.7)
      const breadth = width * (0.18 + 0.98 * Math.sin(pi * t ** 0.8) ** 0.7) * (1 - t ** 1.65)
      const theta = 0.53 + 0.98 * t + 0.42 * curl
      const cross = (2 * u - 1) * breadth
      const ridge = breadth * 0.22 * Math.sin(pi * u)
      return [
        side * (0.132 + 0.079 * (1 - v*v) + turn * arch + 0.018 * curl +
          cross * Math.cos(theta) + ridge * Math.sin(theta) + peel),
        0.277 * v + (tip - (scout ? 0.037 : 0.021)) * t + 0.006 * arch * (u - 0.5),
        0.089 + (alias === 'goldveil' ? 0.015 : 0.049) * arch + (scout ? 0.043 : 0.027) * t*t +
          0.035 * Math.sin(2*pi*t)*t - cross * Math.sin(theta) + ridge * Math.cos(theta),
      ]
    }
    brush.grid(head, 3, 18, leaf, 1, 1.05, 362 + (side + 1))
    // A smaller lock shares the arc to the ear before peeling away.
    brush.grid(head, 2, 14, (u,t) => {
      const s = 0.33 + 0.62*t
      const split = t*t*(3 - 2*t)
      const center = 0.63 + 0.19*t
      const p = leaf(center + (u - 0.5) * 0.42 * Math.sin(pi*t), s, 0.016*split)
      p[1] += 0.027 * split
      p[2] -= 0.025 * split
      return p
    }, 1, 1.13, 367 + (side + 1))
  }
}

// A cropped fade, a windswept hook and a fine fall. Keep the roots in
// the crown batch so these nearer locks turn with the face during speech.
function cheekLocks(brush, head, alias) {
  // Coordinates and widths are thousandths of a head-local unit.
  for (const s of [-1, 1]) {
    const lay = (width, tone, ...points) =>
      brush.ribbon(head, points.map(([x, y, z]) => [s * x / 1000, y / 1000, z / 1000]), width / 1000, tone)
    if (alias === 'ironwright') {
      lay(36, .91, [119,265,65], [179,214,99], [202,141,84], [191,70,89],
        [174,16,94], [161,s * 11 - 28,112])
      lay(21, 1.1, [80,265,129], [142,224,151], [182,182,128], [187,110,109],
        [175,70,116], [164,44 + s * 19,126])
      lay(11, 1.15, [128,234,99], [177,192,130], [179,148,132], [162,115,148], [156,79,144])
      lay(19, .96, [159,199,43], [204,142,63], [212,92,51], [198,40,56], [177,-5,78])
      lay(46, .89, [155,211,-33], [215,144,-47], [207,40,-52], [182,-53,-78], [131,-100,-99])
    } else if (alias === 'marshal') {
      lay(22, 1.12, [97,282,98], [162,226,161], [187,153,144], [180,77,131],
        [157,13,144], [174,-48 + s * 24,151])
      lay(8, 1.21, [142,228,137], [168,167,167], [168,104,146], [152,51,137], [155,19 + s * 18,148])
      lay(15, 1.06, [143,237,107], [209,137,108], [213,59,124], [192,-17,137], [197,-79,127], [224,-101,116])
    } else if (alias === 'runekeeper') {
      lay(18, 1.1, [134,264,91], [168,211,154], [179,122,142], [167,43,133],
        [154,-12,141], [172,-80 + s * 26,137])
      lay(7, 1.15, [123,236,120], [154,188,172], [164,123,153], [155,73,148], [147,24 + s * 16,149])
    }
  }
}
