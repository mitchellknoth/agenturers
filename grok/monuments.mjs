// Build each clearing facing its approach from Cinderwatch. Local negative Z points
// toward the capital. Everything here enters the same instanced batches as the forest.
const tau = 2 * Math.PI
const gold = 0xb48445,
  brass = 0x746048,
  slate = 0x292f42,
  ivory = 0xcebe97
export function monument([name, x, z], add, ground, rand) {
  const angle = Math.atan2(x, z)
  const sn = Math.sin(angle),
    cs = Math.cos(angle)
  const base = ground(x, z)
  function part(type, color, u, y, v, w, h, d, rot = 0, tilt = 0) {
    add(type, color, x + cs * u + sn * v, base + y, z + cs * v - sn * u, w, h, d, angle + rot, tilt)
  }
  function ring(u, y, v, r, color = gold, rot = 0) {
    part('halo', color, u, y, v, r, r, r, rot)
  }
  function pier(u, v, h, color, trim, scale = 1) {
    part('tower', color, u, h / 2 - 1, v, scale, h + 2, scale)
    for (const k of [0, 0.12, 0.83, 0.94, 1])
      part('tower', trim, u, h * k, v, scale * 1.27, 0.19, scale * 1.27)
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8
      part(
        'tower',
        color,
        u + Math.sin(a) * scale * 0.51,
        h * 0.49,
        v + Math.cos(a) * scale * 0.51,
        0.11 * scale,
        h,
        0.11 * scale,
      )
    }
  }
  function shrine(u, y, v, r, tint) {
    for (const s of [-1, 1]) {
      part('tower', brass, u, y + s * r * 0.86, v, r * 0.83, r * 0.22, r * 0.83)
      part(
        'spire',
        gold,
        u,
        y + s * r * 1.23,
        v,
        r * 0.6,
        r * 0.85,
        r * 0.6,
        0,
        s < 0 ? Math.PI : 0,
      )
    }
    part('flame', tint, u, y, v, r * 0.89, r * 1.8, r * 0.89)
    for (let i = 0; i < 4; i++) {
      const a = (i * tau) / 4
      part(
        'block',
        gold,
        u + Math.sin(a) * r * 0.36,
        y,
        v + Math.cos(a) * r * 0.36,
        0.045,
        r * 1.7,
        0.045,
      )
    }
  }
  function grove(u, v, h, leaves) {
    const b = ground(x + cs * u + sn * v, z + cs * v - sn * u) - base
    part('tower', 0x362a32, u, b + h * 0.26, v, h * 0.115, h * 0.62, h * 0.115)
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4 + h,
        l = (0.12 + rand() * 0.21) * h
      const du = Math.cos(a) * l,
        dv = Math.sin(a) * l
      const top = b + h * (0.94 - j * 0.054)
      part(
        'tower',
        0x453039,
        u + du * 0.47,
        top - l * 0.59,
        v + dv * 0.47,
        0.27,
        l * 1.7,
        0.27,
        -a,
        -0.74,
      )
      for (let k = 0; k < 5; k++) {
        const r = (0.11 + 0.15 * rand()) * h
        part(
          'rock',
          leaves[k % 3],
          u + du + Math.sin(k) * r * 0.51,
          top + rand() * 0.7,
          v + dv + Math.cos(k) * r * 0.6,
          r * 1.65,
          r * 0.92,
          r * 1.76,
          a + k,
          rand() * 0.4,
        )
      }
      if (j % 2) shrine(u + du, top - 1.45, v + dv, 0.47, 0xffc66c)
    }
  }

  // Cluster leaves, reeds and embers on the periphery, with a clear fighting lane.
  const frost = name === 'Frostward',
    fire = name === 'Ashfall'
  const foliage = frost
    ? 0xb2f4ff
    : fire
      ? 0xff6622
      : name === 'Saints’ Rest'
        ? 0xe59624
        : name === 'The Red Choir'
          ? 0xca2639
          : 0x54ad8b
  for (let i = 0; i < 165; i++) {
    const a = rand() * tau,
      r = rand() * 17 + 3
    const u = Math.sin(a) * r,
      v = Math.cos(a) * r
    if (Math.abs(u) < 2.5 && v < 3) continue
    const y = ground(x + cs * u + sn * v, z + cs * v - sn * u)
    for (let j = -2; j <= 2; j++) {
      const h = 0.11 + rand() ** 2 * (fire ? 0.17 : frost ? 0.95 : 0.58)
      const c = rand() > 0.6 ? foliage : fire ? 0x472331 : frost ? 0x4998cc : 0x2a544c
      part(
        frost ? 'ice' : fire ? 'rock' : 'shrub',
        c,
        u + j * 0.09,
        y - base + h * 0.26,
        v + rand() * 0.2,
        h * 0.31,
        h,
        h * 0.28,
        a,
        -j * 0.31,
      )
    }
    if (i % 4 === 0) part('flame', foliage, u, y - base + rand() * 1.35, v, 0.06, 0.075, 0.06)
  }
  if (name === 'Blackfen' || name === 'Saints’ Rest') {
    const fen = name === 'Blackfen'
    const leaves = fen ? [0x1a7469, 0x1b5141, 0x264648] : [0xbd6326, 0xc38a39, 0xf4b454]
    for (let i = 0; i < 13; i++) {
      const a = i * 0.38 - 2.28
      grove(Math.sin(a) * (11 + rand() * 6), Math.cos(a) * 13, 6 + rand() * 8, leaves)
    }
    if (fen) {
      for (let i = 0; i < 160; i++) {
        const a = tau * rand(),
          r = 4 + rand() * 11,
          u = Math.sin(a) * r,
          v = Math.cos(a) * r
        const b = ground(x + cs * u + sn * v, z + cs * v - sn * u) - base
        const h = 0.3 + rand() ** 4 * 1.7
        part('tower', 0xc2ac90, u, b + h / 2, v, h * 0.14, h, h * 0.14)
        part('spire', i % 3 ? 0x217e81 : 0x9acad1, u, b + h, v, h * 0.88, h * 0.4, h * 0.88)
        part('flame', 0x54ffb9, u, b + h * 0.95, v, h * 0.78, h * 0.09, h * 0.78)
      }
    } else {
      for (let i = -3; i <= 3; i++) {
        const h = 4.8 - Math.abs(i) * 0.71
        pier(i * 2.5, 7, h, ivory, gold)
        shrine(i * 2.5, h + 1.3, 7, 0.82, 0xffdf74)
      }
      ring(0, 6, 7, 4.2)
      ring(0, 6, 7, 4.5)
    }
  } else if (name === 'The Red Choir') {
    for (let i = -8; i <= 8; i++) {
      const h = 4 + Math.abs(Math.cos(i * 0.58)) * 6
      const u = i * 1.09,
        v = 10 - i * i * 0.085
      pier(u, v, h, 0x832632, gold, 0.84)
      part('spire', gold, u, h + 1.4, v, 0.9, 3, 0.9)
      part('light', 0xff7647, u, h * 0.51, v - 0.5, 0.07, h * 0.51, 0.08)
      part('block', 0xb31932, u, h * 0.61, v - 0.47, 0.66, h * 0.63, 0.06)
    }
    for (let i = 0; i < 3; i++) {
      ring(0, 5, 7 - i * 0.6, 3 + i * 0.4)
      for (let j = 0; j < 18; j++) {
        const a = (j * tau) / 18
        part(
          'crystal',
          i === 2 ? gold : 0x91182a,
          Math.sin(a) * 3.65,
          5 + Math.cos(a) * 3.65,
          7 - i * 0.6,
          0.43,
          1.9,
          0.38,
          0,
          -a,
        )
      }
    }
    shrine(0, 5, 6, 1.7, 0xff311d)
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++)
        grove(s * (12 + rand() * 3), 9 - i * 4, 5 + rand() * 6, [0xb72c26, 0x92343b, 0xd53f26])
  } else if (name === 'Frostward') {
    for (let i = 0; i < 90; i++) {
      const a = rand() * 4.9 - 2.45,
        r = 6 + rand() * 12,
        h = ((0.6 + rand() ** 3 * 13) * r) / 13
      const u = Math.sin(a) * r,
        v = Math.cos(a) * r
      const tilt = -Math.sin(a) * 0.43
      part(
        'ice',
        i % 3 ? 0x54b7d2 : 0xb6f3fe,
        u,
        h * 0.22,
        v,
        h * 0.37,
        h * 1.7,
        h * 0.42,
        a * 0.1,
        tilt,
      )
      part('flame', 0x92eefe, u, h * 0.22, v, h * 0.39, h * 0.79, h * 0.4, a * 0.1, tilt)
    }
    ring(0, 5, 6, 3.7, ivory)
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      part('flame', 0xb2faff, Math.sin(a) * 3.6, 5 + Math.cos(a) * 3.6, 6, 0.17, 2, 0.17, 0, -a)
    }
  } else if (name === 'Ashfall') {
    for (let i = 0; i < 80; i++) {
      const a = rand() * 4.9 - 2.45,
        r = 7 + rand() * 11,
        h = 1 + rand() ** 2 * 11
      const u = Math.sin(a) * r,
        v = Math.cos(a) * r
      part('tower', 0x312631, u, h * 0.5 - 1, v, 2, h + 2, 2)
      part('tower', 0xe24716, u, h + 0.13, v, 1.86, 0.24, 1.86)
      part('light', 0xff580f, u, h * 0.61, v, 0.13, h * 0.68, 2.01, a)
      part('flame', 0xff7622, u, h + rand() * 1.3, v, 0.11, rand() * 0.46, 0.13)
    }
    for (const s of [-1, 1]) {
      pier(s * 4, 5, 6, slate, brass, 2)
      part('crystal', 0x201c23, s * 3.2, 8, 5, 2, 6, 2, 0, s * 0.34)
      shrine(s * 4, 3, 3.8, 1.18, 0xff5714)
    }
  } else if (name === 'Sunken Abbey') {
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const h = i === 3 && s === 1 ? 2 : 6 + rand() * 0.57
        const v = 10 - i * 3.7
        pier(s * 5, v, h, 0x899891, 0x475a63, 1.3)
        if (h > 4) {
          part('block', 0x879b92, s * 2.7, h + 1.7, v, 0.81, 6.35, 0.77, 0, s * 0.91)
          part('block', gold, s * 2.7, h + 1.38, v, 0.12, 6.35, 0.81, 0, s * 0.91)
        }
        for (let j = 0; j < 13; j++)
          part(
            'pine',
            0x346355,
            s * (4.57 + rand()),
            h - rand(),
            v + rand(),
            0.26,
            rand() * 3,
            0.24,
            0,
            Math.PI,
          )
      }
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      ring(Math.sin(a) * 1.5, 5 + Math.cos(a) * 1.5, 10, 0.93)
      part(
        'flame',
        i % 2 ? 0x7dcfc5 : 0x937cd1,
        Math.sin(a) * 1.5,
        5 + Math.cos(a) * 1.5,
        10,
        0.53,
        1.46,
        0.33,
        0,
        -a,
      )
    }
    ring(0, 5, 10, 2.6)
  } else if (name === 'Crowspire') {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        const r = 1.3 + i * 0.75,
          h = 11 - i * 0.57
        part('crystal', 0x1b192d, s * r, 5 + i * 0.37, 8, 0.99, h, 2.3, 0, -s * 0.58)
        part('block', gold, s * r, 5 + i * 0.37, 6.93, 0.08, h * 0.68, 0.11, 0, -s * 0.58)
      }
      for (let j = 0; j < 4; j++) {
        const h = 12 - j * 2.2
        pier(s * 9, 7 - j * 4, h, slate, 0x574658)
        part('spire', 0x18182a, s * 9, h + 3, 7 - j * 4, 1.6, 7, 1.6)
      }
    }
    ring(0, 6, 6, 2.4)
    shrine(0, 6, 6, 1.63, 0xb254ff)
  }
}
