// Enamel petals, brooch settings and hair pins are baked into the existing
// metal batch. Front-biased placement keeps the ornaments visible in a lineup.
export function ornaments(w, head, loose, alias) {
  const gold = 0xcc9d5a,
    pearl = 0xffeacb
  function flower(side, x, y, z, scale, petal) {
    for (let i = 0; i < 5; i++) {
      const a = (2 * Math.PI * i) / 5 + 0.22,
        dx = Math.sin(a),
        dy = Math.cos(a)
      w.gem(
        head,
        petal,
        [side * (x + dx * 0.021 * scale), y + dy * 0.021 * scale, z - dx * 0.009 * scale],
        [0.013 * scale, 0.023 * scale, 0.009 * scale],
        [0.2, side * 0.45, -side * a],
      )
    }
    w.gem(head, gold, [side * x, y, z + 0.008], [0.012 * scale, 0.012 * scale, 0.01 * scale])
    w.gem(
      head,
      pearl,
      [side * x, y + 0.002, z + 0.014],
      [0.005 * scale, 0.005 * scale, 0.005 * scale],
    )
  }
  if (alias === 'marshal') {
    w.ring(loose, 0x68454a, [0, -0.132, -0.218], 0.072, 0.009, [Math.PI / 2, 0, 0])
    // Twin folded blades form a single V across the temple.
    const clasp = [0.167, 0.206, 0.199]
    for (const tip of [
      [0.113, 0.276, 0.204],
      [0.149, 0.273, 0.195],
    ]) {
      w.rod(head, 0xb17c43, clasp, tip, 0.008, 0.0015)
      w.rod(
        head,
        0xf0d598,
        [clasp[0], clasp[1], clasp[2] + 0.005],
        [tip[0], tip[1], tip[2] + 0.003],
        0.004,
        0.001,
      )
    }
    w.gem(head, gold, clasp, [0.012, 0.013, 0.009])
  }
  if (alias === 'ironwright') {
    // Hammered amber studs mark the exposed temple and earlobe.
    for (const [x, y, z, r] of [
      [-0.184, 0.212, 0.142, 0.014],
      [-0.201, 0.178, 0.117, 0.011],
      [-0.198, 0.014, 0.031, 0.014],
    ]) {
      w.gem(head, 0x97663c, [x, y, z], [r * 1.2, r * 1.2, r])
      w.gem(head, 0xedb865, [x - 0.002, y + 0.003, z + 0.005], [r, r, 0.7 * r])
    }
    // A hammered silver staple follows the short left temple into the back.
    for (const height of [0.178, 0.201]) {
      for (let j = 0; j < 5; j++) {
        const a = -0.88 - j * 0.24,
          b = a - 0.24
        const pin = (t) => [
          0.234 * Math.sin(t),
          height + 0.018 * Math.cos(t),
          0.235 * Math.cos(t) - 0.007,
        ]
        w.rod(head, 0x867e76, pin(a), pin(b), 0.0038, 0.003)
      }
    }
  }
  if (alias === 'runekeeper') {
    // Lilac prism drops on ear wires. The hook passes around the front
    // section, then hangs vertically with a warm catch above the facet.
    for (const side of [-1, 1]) {
      const hook = [side * 0.176, 0.005, 0.177]
      const bend = [side * 0.208, -0.012, 0.098]
      w.rod(head, gold, [side * 0.191, 0.002, 0.021], bend, 0.002)
      w.rod(head, gold, bend, hook, 0.002)
      w.gem(head, pearl, hook, [0.009, 0.01, 0.008])
      w.rod(head, gold, hook, [side * 0.161, -0.043, 0.201], 0.003)
      const x = side * 0.161
      const cut = [
        [x, -0.041],
        [x - 0.014, -0.068],
        [x, -0.116],
        [x + 0.014, -0.068],
      ]
      w.plate(head, 0xbf8ce2, cut, 0.204, 0.013)
      w.plate(head, 0x9e77bb, cut, 0.204, -0.01)
    }
    // The dark setting runs from the crown to the raised rim.
    const cz = -0.278
    w.gem(head, 0x563958, [0, 0.124, -0.246], [0.055, 0.057, 0.038])
    w.gem(head, 0x402748, [0, 0.124, -0.262], [0.049, 0.049, 0.022])
    w.plate(
      head,
      0xffde94,
      [
        [-0.012, 0.136],
        [0.0, 0.162],
        [0.012, 0.136],
        [0.0, 0.088],
      ],
      -0.285,
      -0.007,
    )
    w.plate(
      head,
      0xffde94,
      [
        [-0.029, 0.122],
        [0.0, 0.134],
        [0.028, 0.122],
        [0.0, 0.114],
      ],
      -0.287,
      -0.007,
    )
    w.ring(head, gold, [0, 0.124, cz], 0.057, 0.006, [0, 0, 0.3], false, Math.PI * 1.65)
    w.gem(head, 0xc6a5fa, [0.001, 0.053, cz - 0.003], [0.013, 0.023, 0.009], [0, 0, 0])
  }
  if (alias === 'glasswing') {
    flower(1, 0.174, 0.248, 0.138, 1.36, 0xd8f8ec)
    flower(1, 0.204, 0.213, 0.124, 0.87, 0xbcebe0)
    for (let i = 0; i < 3; i++)
      w.gem(
        head,
        0xa6d9d0,
        [0.181 + i * 0.012, 0.273 + i * 0.011, 0.138 - i * 0.012],
        [0.009, 0.03 - i * 0.004, 0.007],
        [0.16, 0.31, -0.59 - i * 0.23],
      )
    // Folded enamel wings echo the embroidery on the travel mantle.
    w.gem(head, 0x275267, [-0.024, 0.104, -0.25], [0.061, 0.035, 0.036])
    const body = [-0.024, 0.104]
    const facet = (s, points, hex, lift, scale) =>
      w.plate(
        head,
        hex,
        points.map(([x, y]) => [body[0] + s * x * scale, body[1] + y * scale]),
        -0.281 - lift,
        -0.006,
      )
    for (const s of [-1, 1]) {
      const above = [
        [0, 0],
        [0.036, 0.045],
        [0.112, 0.066],
        [0.096, 0.023],
        [0.055, 0.001],
        [0.021, -0.005],
      ]
      const below = [
        [0.004, 0],
        [0.062, -0.006],
        [0.068, -0.042],
        [0.043, -0.031],
        [0.026, -0.068],
      ]
      for (const [wing, tint] of [
        [above, 0x52969e],
        [below, 0x436a86],
      ]) {
        facet(s, wing, 0xe9bc79, 0, 1)
        facet(s, wing, tint, 0.007, 0.85)
      }
      facet(
        s,
        [
          [0.007, 0],
          [0.038, 0.027],
          [0.09, 0.046],
          [0.047, 0.014],
        ],
        0xecfff3,
        0.014,
        1,
      )
      w.rod(
        head,
        0xffdda7,
        [-0.024, 0.102, -0.292],
        [-0.024 + s * 0.038, 0.158, -0.28],
        0.003,
        0.0015,
      )
    }
    w.gem(head, pearl, [-0.024, 0.102, -0.3], [0.012, 0.029, 0.009])
  }
  if (alias === 'goldveil') {
    w.shell(head, 0xa4662c, 14, 2, (s, t) => {
      const a = 0.28 + 1.13 * (s - 0.5),
        r = 0.248 + 0.018 * t
      return [r * Math.sin(a), 0.103 + 0.06 * (s - 0.5) + t * 0.009, -r * Math.cos(a)]
    })
    for (let i = -3; i <= 3; i++) {
      const a = 0.28 + 0.18 * i
      const x = 0.266 * Math.sin(a),
        y = 0.107 + 0.01 * i,
        z = -0.269 * Math.cos(a)
      w.gem(
        head,
        i === -1 ? pearl : 0xefbe69,
        [x, y, z],
        [0.013, 0.043 - 0.005 * Math.abs(i), 0.006],
        [0.1, -a, -0.68 + i * 0.06],
      )
    }
  }
  if (alias === 'augur') flower(-1, 0.186, 0.214, 0.103, 1.28, 0xffb6ac)
  if (alias === 'oathkeeper' || alias === 'goldveil') {
    const side = alias === 'goldveil' ? 1 : -1
    const seat = alias === 'goldveil' ? 0.012 : 0
    for (let i = 0; i < 4; i++) {
      w.gem(
        head,
        i % 2 ? pearl : gold,
        [side * (0.131 + seat + 0.015 * i), 0.265 + seat / 2 - 0.018 * i, 0.165 + seat - 0.012 * i],
        [0.013, 0.031, 0.01],
        [0.19, side * 0.42, side * (0.6 + i * 0.13)],
      )
    }
  }
  if (alias === 'pathfinder') {
    const sun = [-0.219, 0.341, -0.017]
    w.gem(loose, 0xe8b15b, sun, [0.024, 0.024, 0.012])
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      w.rod(
        loose,
        gold,
        [sun[0] + 0.022 * Math.cos(a), sun[1] + 0.022 * Math.sin(a), sun[2]],
        [sun[0] + 0.044 * Math.cos(a), sun[1] + 0.044 * Math.sin(a), sun[2]],
        0.007,
        0.0015,
      )
    }
    // A split, citron-enamel fletching turns towards the front of the
    // ponytail. Both fins share the tie's pinned base.
    for (const [tilt, height] of [
      [-0.047, 0.072],
      [0.019, 0.053],
    ]) {
      w.shell(
        loose,
        (u) => (u < 0.3 ? gold : 0xb4ba6b),
        3,
        9,
        (u, t) => {
          const width = 0.017 * Math.sin(Math.PI * t) ** 0.75
          return [
            -0.21 + tilt * t + (2 * u - 1) * width,
            0.34 + height * t,
            -0.037 + 0.033 * Math.sin(Math.PI * t) + 0.008 * Math.sin(Math.PI * u),
          ]
        },
      )
    }
    // Clasp the tail at its pin. Its metal follows the same loose joint as
    // the hair while all vertices here remain above the drape bend.
    w.shell(
      loose,
      (u, t) => (t < 0.2 || t > 0.8 ? gold : 0x4a685a),
      20,
      5,
      (u, t) => {
        const a = 2 * Math.PI * u,
          r = 0.054 + 0.003 * Math.sin(t * Math.PI)
        return [
          -0.192 - 0.019 * t + 0.008 * Math.cos(a),
          0.315 + r * Math.cos(a),
          -0.099 + 0.69 * r * Math.sin(a),
        ]
      },
    )
    // A short split bow rises above the gathered tail. Its two curved
    // hems pick up the light from either side of the shoulder.
    for (const side of [-1, 1]) {
      w.shell(
        loose,
        (u, t) => (u < 0.18 || u > 0.82 ? gold : 0x76613c),
        5,
        12,
        (u, t) => {
          const across = (u - 0.5) * 0.033 * Math.sin(Math.PI * t)
          const reach = Math.sin(Math.PI * t) * (0.091 + 0.017 * side)
          return [
            -0.207 + side * reach,
            0.343 +
              (0.077 + 0.02 * side) * Math.sin(t * Math.PI) -
              0.019 * Math.sin(t * Math.PI * 2) +
              across,
            -0.096 + 0.022 * Math.sin(2 * Math.PI * t) + 0.011 * side * t,
          ]
        },
      )
    }
    w.gem(loose, 0xe2bf80, [-0.207, 0.343, -0.093], [0.021, 0.02, 0.019])
    for (let i = 0; i < 3; i++)
      w.gem(
        loose,
        i === 1 ? pearl : gold,
        [-0.194 - 0.009 * i, 0.345 + 0.009 * i, -0.065],
        [0.01, 0.024, 0.01],
        [0.12, -0.29, -0.46 - i * 0.26],
      )
  }
  if (alias === 'aegis') {
    for (let i = 0; i < 2; i++)
      w.rod(
        head,
        0xc1d6dc,
        [0.133 + i * 0.01, 0.25, 0.153],
        [0.183 + i * 0.006, 0.212, 0.116 - i * 0.011],
        0.0035,
        0.003,
      )
  }
  if (alias === 'astrolabe') {
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * i) / 4
      w.gem(head, i % 2 ? gold : pearl, [-0.17, 0.224, 0.147], [0.006, 0.028, 0.006], [0, -0.55, a])
    }
  }
  if (alias === 'astrolabe' || alias === 'runekeeper') {
    const side = alias === 'astrolabe' ? -1 : 1
    w.gem(head, gold, [side * 0.182, 0.204, 0.127], [0.014, 0.025, 0.008], [0.1, side * 0.53, 0.08])
    w.gem(
      head,
      0xbba5ef,
      [side * 0.183, 0.205, 0.135],
      [0.009, 0.017, 0.006],
      [0.1, side * 0.53, 0.08],
    )
  }
}
