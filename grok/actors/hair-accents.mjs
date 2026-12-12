// Enamel petals, brooch settings and hair pins are baked into the existing
// metal batch. Front-biased placement keeps the ornaments visible in a lineup.
export function ornaments(w, head, alias) {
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
    for (let i = 0; i < 3; i++)
      w.gem(
        head,
        i === 1 ? pearl : gold,
        [-0.164 - i * 0.016, 0.321 + i * 0.012, -0.06],
        [0.012, 0.035, 0.013],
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
