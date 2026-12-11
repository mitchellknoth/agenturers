// Repoussé seams, chased leaf scrolls and embroidered cloth all follow the same
// sampled surfaces as their substrate, so highlights stay attached in motion.
export function finishRegalia(
  { shell, gem, rod },
  { chest, head, mantle, kind, breadth, iron, steel, trim, cloth, rune },
) {
  const stone = kind === 'golem'
  const sovereign = kind === 'king'
  const hood = ['seer', 'ranger', 'wraith'].includes(kind)
  const pi = Math.PI

  function line(parent, color, points, radius, lit = false) {
    for (let i = 1; i < points.length; i++)
      rod(parent, color, points[i - 1], points[i], radius, radius, lit, 4, true)
  }
  function trace(parent, color, point, steps, radius) {
    line(
      parent,
      color,
      Array.from({ length: steps + 1 }, (_, i) => point(i / steps)),
      radius,
    )
  }

  // Overlapping lames curve around the ribs. The relief follows each lame,
  // including its turn away from the camera near the sides of the torso.
  for (let row = 0; row < 3; row++) {
    function lame(u, v, lift = 0) {
      const x = 2 * u - 1
      const width = breadth * (0.85 + row * 0.095)
      return [
        width * x * (1 - 0.13 * v),
        0.265 + row * 0.15 - 0.15 * v + x * x * 0.073,
        0.213 + row * 0.017 + 0.035 * Math.sin(pi * v) - 0.128 * x * x + lift,
      ]
    }
    shell(chest, row === 1 ? iron : steel, 12, 4, lame)
    trace(chest, trim, (u) => lame(u, 0.91, 0.004), 12, 0.0055)
    for (const side of [-1, 1]) {
      for (const x of [0.34, 0.8]) {
        gem(chest, trim, lame((1 + side * x) / 2, 0.72, 0.007), [0.012, 0.012, 0.006])
      }
      // A curling stem and two swept leaves on either side of the center ridge.
      const petal = (t, branch) =>
        lame(0.5 + side * (0.055 + 0.35 * t), 0.6 - 0.27 * t + branch * Math.sin(pi * t) * 0.19, 0.007)
      for (const branch of [-1, 1])
        trace(chest, trim, (t) => petal(t, branch), 8, row === 2 ? 0.005 : 0.0035)
    }
  }

  for (const side of [-1, 1]) {
    const arm = chest.getObjectByName('arm' + side)
    const radius = stone ? 0.32 : sovereign ? 0.25 : 0.19
    for (let layer = 0; layer < 2; layer++) {
      function shoulder(u, v) {
        const a = (u - 0.5) * 1.66 * pi,
          width = radius * (0.93 + 0.13 * Math.sin(v * pi) - 0.1 * layer)
        return [
          side * (0.025 + Math.cos(a) * width),
          0.06 - 0.085 * v - 0.078 * layer - 0.045 * Math.cos(a),
          Math.sin(a) * width,
        ]
      }
      shell(arm, layer ? iron : steel, 16, 4, shoulder)
      trace(arm, trim, (t) => shoulder(t, 0.94), 16, 0.006)
      for (const u of [0.22, 0.5, 0.78]) gem(arm, trim, shoulder(u, 0.65), [0.015, 0.015, 0.015])
    }

    const brow = [
      [0.014, 0.097, 0.221],
      [0.075, 0.117, 0.22],
      [0.143, 0.134, 0.198],
      [0.17, 0.11, 0.174],
    ]
    line(
      head,
      hood ? cloth : trim,
      brow.map(([x, y, z]) => [side * x, y, z]),
      0.013,
    )
    gem(head, rune, [side * 0.073, 0.097, 0.214], [0.027, 0.014, 0.009], null, true)
    gem(head, 0xfff5cb, [side * 0.073, 0.097, 0.224], [0.008, 0.011, 0.005], null, true)
    if (!hood) {
      for (let i = 0; i < 3; i++)
        line(
          head,
          trim,
          [
            [side * (0.044 + i * 0.031), 0.06 + i * 0.004, 0.208],
            [side * (0.046 + i * 0.028), -0.032 + i * 0.016, 0.204],
          ],
          0.0045,
        )
      trace(
        head,
        steel,
        (t) => [side * (0.115 + 0.08 * Math.sin(pi * t)), 0.14 - 0.2 * t, 0.139 - 0.15 * Math.sin(pi * t)],
        8,
        0.017,
      )
    }
    const hand = chest.getObjectByName('hand' + side)
    for (const y of [-0.075, -0.181]) {
      const radius = stone ? 0.2 : 0.102
      trace(
        hand,
        0x664a37,
        (t) => [
          radius * Math.sin(2 * pi * t),
          y + 0.014 * Math.cos(2 * pi * t),
          (radius + 0.003) * Math.cos(2 * pi * t),
        ],
        10,
        0.014,
      )
      gem(hand, trim, [0, y, radius + 0.008], [0.029, 0.018, 0.008])
    }
  }

  // A pointed coif in the rear view; a central seam splits its two turned edges.
  if (hood) {
    const coif = (u, v) => {
      const a = (u - 0.5) * 1.09 * pi
      const radius = 0.09 + 0.133 * Math.sin(pi * (0.12 + 0.76 * v))
      return [
        radius * Math.sin(a),
        0.357 - 0.49 * v - 0.08 * v * Math.cos(a),
        -0.026 - radius * Math.cos(a),
      ]
    }
    shell(head, cloth, 14, 6, coif, true)
    for (const u of [0.03, 0.48, 0.52, 0.97]) trace(head, trim, (t) => coif(u, 0.04 + 0.91 * t), 8, 0.004)
    trace(head, iron, (t) => coif(t, 0.98), 16, 0.012)
  }
  if (stone) {
    // Kiln seams run across the stone back where a cloth mantle would sit.
    for (const side of [-1, 1]) {
      const seam = [
        [0.02, 0.54, -0.2],
        [0.15, 0.49, -0.19],
        [0.12, 0.38, -0.2],
        [0.29, 0.28, -0.15],
        [0.26, 0.19, -0.14],
      ]
      line(
        chest,
        rune,
        seam.map(([x, y, z]) => [side * x, y, z]),
        0.011,
        true,
      )
    }
    return
  }
  const length = sovereign || kind === 'wraith' ? 1.49 : kind === 'ranger' ? 0.99 : 1.25
  function drape(u, v, lift = 0) {
    const x = 2 * u - 1
    const fold = Math.cos(5 * pi * x + v * 0.5)
    return [
      x * breadth * (1 + 0.79 * v),
      -v * length + v * v * (0.14 * x * x + 0.042 * fold),
      -0.235 - 0.115 * (1 - x * x) - 0.11 * v - (0.024 + 0.025 * v) * fold - lift,
    ]
  }
  shell(mantle, cloth, 40, 10, drape, true)
  for (const side of [-1, 1]) {
    for (const edge of [0.885, 0.96])
      trace(mantle, trim, (t) => drape((1 + side * edge) / 2, 0.04 + 0.92 * t, 0.005), 10, 0.005)
    for (const hem of [0.91, 0.966])
      trace(mantle, trim, (t) => drape(0.5 + side * t * 0.479, hem, 0.006), 22, 0.0055)
    // A mirrored embroidered branch tapers from the clasp into the folded back.
    trace(
      mantle,
      trim,
      (t) => drape(0.5 + side * 0.29 * Math.sin(pi * t), 0.1 + 0.47 * t, 0.008),
      22,
      0.008,
    )
    for (let i = 0; i < 4; i++) {
      const t = 0.16 + i * 0.16
      trace(
        mantle,
        trim,
        (s) =>
          drape(
            0.5 + side * (0.29 * Math.sin(pi * t) - 0.12 * s),
            0.1 + 0.47 * t - 0.057 * Math.sin(pi * s) - 0.055 * s,
            0.009,
          ),
        8,
        0.005,
      )
    }
  }
}
