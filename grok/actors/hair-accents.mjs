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
    w.gem(head, pearl, [side * x, y + 0.002, z + 0.014], [0.005 * scale, 0.005 * scale, 0.005 * scale])
  }
  if (alias === 'marshal') {
    w.ring(loose, 0x68454a, [0, -.132, -.218], .072, .009, [Math.PI / 2, 0, 0])
    // Folded brass laurel at the right temple, following the skull to its rear quarter.
    for (let i = 0; i < 6; i++) {
      const a = 1.06 + 0.237 * i,
        x = 0.225 * Math.sin(a),
        z = 0.221 * Math.cos(a) - 0.006
      w.gem(
        head,
        i % 2 ? gold : 0xebc589,
        [x, 0.166 + 0.012 * i, z],
        [0.008, 0.031, 0.014],
        [0.2, a - 0.1, 0.56],
      )
      if (i < 5)
        w.rod(
          head,
          gold,
          [x, 0.154 + 0.012 * i, z],
          [0.225 * Math.sin(a + 0.237), 0.166 + 0.012 * i, 0.221 * Math.cos(a + 0.237) - 0.006],
          0.003,
        )
    }
  }
  if (alias === 'ironwright') {
    // A hammered silver staple follows the short left temple into the back.
    for (const height of [0.178, 0.201]) {
      for (let j = 0; j < 5; j++) {
        const a = -1.04 - j * 0.24,
          b = a - 0.24
        const pin = (t) => [
          0.22 * Math.sin(t),
          height + 0.018 * Math.cos(t),
          0.212 * Math.cos(t) - 0.007,
        ]
        w.rod(head, 0xaebfce, pin(a), pin(b), 0.0045, 0.004)
      }
    }
  }
  if (alias === 'runekeeper') {
    const cz = -0.239
    w.ring(head, gold, [0, 0.133, cz], 0.047, 0.0045, [0, 0, 0.3], false, Math.PI * 1.65)
    w.gem(head, 0xc6a5fa, [0.019, 0.117, cz - 0.005], [0.013, 0.023, 0.009], [0, 0, -0.36])
  }
  if (alias === 'glasswing') {
    flower(1, 0.162, 0.242, 0.126, 1.36, 0xd8f8ec)
    flower(1, 0.192, 0.207, 0.112, 0.87, 0xbcebe0)
    for (let i = 0; i < 3; i++)
      w.gem(
        head,
        0xa6d9d0,
        [0.169 + i * 0.012, 0.267 + i * 0.011, 0.126 - i * 0.012],
        [0.009, 0.03 - i * 0.004, 0.007],
        [0.16, 0.31, -0.59 - i * 0.23],
      )
  }
  if (alias === 'augur') flower(-1, 0.186, 0.214, 0.103, 1.28, 0xffb6ac)
  if (alias === 'oathkeeper' || alias === 'goldveil') {
    const side = alias === 'goldveil' ? 1 : -1
    for (let i = 0; i < 4; i++) {
      w.gem(
        head,
        i % 2 ? pearl : gold,
        [side * (0.131 + 0.015 * i), 0.265 - 0.018 * i, 0.165 - 0.012 * i],
        [0.013, 0.031, 0.01],
        [0.19, side * 0.42, side * (0.6 + i * 0.13)],
      )
    }
  }
  if (alias === 'pathfinder') {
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
          const reach = Math.sin(Math.PI * t) * (0.08 + 0.01 * side)
          return [
            -0.207 + side * reach,
            0.343 + 0.041 * Math.sin(t * Math.PI) - 0.019 * Math.sin(t * Math.PI * 2) + across,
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
    w.gem(head, 0xbba5ef, [side * 0.183, 0.205, 0.135], [0.009, 0.017, 0.006], [0.1, side * 0.53, 0.08])
  }
}
