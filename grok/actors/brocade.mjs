import { CanvasTexture, SRGBColorSpace, Uint16BufferAttribute } from 'three'

// The cloth print cuts across the hem. Keep a separate set of coordinates
// for the facing so its edge follows the actual cut and all four bends.
// The sheet is shared by the whole cast. The gutter at (0,0) has no thread.
const side = 192
const gutter = 8
const edge = side - 2 * gutter
const scale = 65535 / (4 * side)
const thread = { value: null }
const threaded = { value: false }

export function stitch(geometry, columns, tile, wrap = false) {
  const count = geometry.attributes.position.count
  const uv = new Uint16Array(2 * count)
  const rows = count / (columns + 1) - 1
  const left = (tile % 4) * side + gutter
  const top = Math.floor(tile / 4) * side + gutter
  for (let i = 0; i < count; i++) {
    const u = (i % (columns + 1)) / columns
    const v = Math.floor(i / (columns + 1)) / rows
    const across = wrap ? u : Math.max(0, Math.min(1, 2 * u - 0.5))
    uv[i * 2] = Math.round((left + edge * across) * scale)
    uv[i * 2 + 1] = Math.round((top + edge * v) * scale)
  }
  return geometry.setAttribute('stitch', new Uint16BufferAttribute(uv, 2, true))
}

export function trimPanels(material, main, layers, columns, tile) {
  stitch(main, columns, tile)
  for (const g of layers)
    if (!g.hasAttribute('stitch'))
      g.setAttribute('stitch', new Uint16BufferAttribute(g.attributes.position.count * 2, 2, true))
  material.defines.BROCADE = 1
  material.uniforms.thread = thread
  material.uniforms.threaded = threaded
}

export function layThread() {
  if (thread.value || typeof document === 'undefined' || typeof Path2D === 'undefined') return
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = side * 4
  const c = sheet.getContext('2d')
  if (!c) return
  for (const tile of [2, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14]) {
    c.save()
    c.translate((tile % 4) * side + gutter, Math.floor(tile / 4) * side + gutter)
    c.scale(edge / 240, edge / 240)
    c.beginPath()
    c.rect(-3, -3, 246, 246)
    c.clip()
    pattern(c, tile)
    c.restore()
  }
  const map = new CanvasTexture(sheet)
  map.colorSpace = SRGBColorSpace
  map.flipY = false
  map.anisotropy = 4
  thread.value = map
  threaded.value = true
}

// Draw the paths at load time only. Metallic thread has a fine dark couching
// line beneath it, a coloured mid-tone and a short almost-white glint.
function pattern(c, tile) {
  const silver = [3, 4, 6, 13, 14].includes(tile)
  const [accent, shade] = {
    2: ['#c5d46b', '#29242b'],
    3: ['#b581ce', '#342236'],
    4: ['#71d4cd', '#123345'],
    6: ['#85afc7', '#19334c'],
    7: ['#ce4457', '#341323'],
    8: ['#978cf1', '#272041'],
    9: ['#b78476', '#382933'],
    10: ['#c2b463', '#223129'],
    11: ['#eca0b3', '#542e44'],
    13: ['#89659d', '#633f6b'],
    14: ['#b290ce', '#392943'],
  }[tile]
  const metallic = c.createLinearGradient(25, 172, 223, 202)
  const colors = silver
    ? ['#938cb7', '#fff1df', '#c2c9e3', '#fffaf7', '#928eaf']
    : ['#c6824f', '#ffeaaa', '#b88353', '#ffebb6', '#bd8961']
  colors.forEach((color, i) => metallic.addColorStop(i * 0.25, color))
  c.lineJoin = 'round'
  function shape(d, fill, border, width = 1) {
    const p = new Path2D(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (border) {
      c.lineWidth = width
      c.strokeStyle = border
      c.stroke(p)
    }
  }
  function thread(d, width = 1.55, color = metallic) {
    shape(d, null, shade, width + 1.4)
    shape(d, null, color, width)
  }
  const diamond = (x, y, w, h, col = metallic) =>
    shape(`M${x} ${y - h}l${w} ${h} -${w} ${h} -${w} -${h}Z`, col, shade, 1.3)
  const turn = (x, y, angle, draw) => {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    draw()
    c.restore()
  }
  function bloom(x, y, size) {
    turn(x, y, 0.12, () => {
      c.scale(size, size)
      for (let i = 0; i < 5; i++)
        turn(0, 0, (i * 2 * Math.PI) / 5, () => {
          shape('M0 0Q-14 -11 -6 -21L0 -18L5 -22Q13 -10 0 0Z', accent, metallic, 1.6)
          shape('M0 0L-2 -12L2 -9Z', '#fff2dd')
        })
      diamond(0, 0, 4, 6)
    })
  }
  function sprig(x, y, angle, size) {
    turn(x, y, angle, () => {
      c.scale(size, size)
      thread('M0 0Q2 -40 21 -72', 1.35)
      for (let j = 0; j < 3; j++)
        turn(2 + j * 4, -9 - j * 14, 0.05 + j * 0.14, () => {
          shape(
            'M0 0Q-14 -6 -10 -21Q0 -15 0 0M1 -5Q5 -20 17 -22Q14 -8 1 -5',
            accent,
            metallic,
            1.75,
          )
        })
      shape('M13 -56Q13 -78 28 -85Q28 -68 13 -56', metallic)
    })
  }
  if (tile === 14) {
    // The violet stole is much longer than it is wide.
    shape('M9 0H30V240H9ZM215 0H229V240H215Z', shade)
    shape('M17 0H23V240H17ZM215 0H218V240H215Z', metallic)
    shape('M21 163L115 144L213 163L122 186Z', shade, metallic, 2)
    shape('M25 163L116 149L207 163L112 160Z', accent)
    shape('M87 169L114 155L151 169L117 179Z', metallic)
    shape('M21 217L120 235L212 217L215 225L120 243L21 225Z', metallic)
    return
  }
  if (tile === 13) {
    // Turned facing on the long ivory wrap. The violet underdress gets
    // its own moon, independent of the texture sample on the overlap.
    shape('M5 8L30 0L28 219L240 217L240 239L5 239Z', '#432749b0')
    thread('M12 5L12 232L238 232 M25 6L25 222L236 224', 2.2)
    thread('M17 149L44 191L33 217L76 228L49 234L18 213Z', 2)
    shape('M31 201Q35 138 84 150Q58 151 52 176Q49 201 31 201', shade)
    shape('M34 195Q61 163 80 175Q57 174 34 213', accent)
    shape('M41 13Q111 36 91 93Q83 58 41 48L34 69Z', '#723e7859')
    thread('M38 20Q121 61 84 100L61 80L43 99L109 125Q121 159 187 149', 1.9)
    shape('M82 86Q116 64 150 77Q113 75 97 106Z', shade)
    shape('M86 86Q113 73 127 75L98 93Z', accent)
    diamond(86, 94, 9, 19)
    diamond(37, 200, 8, 14)
    for (let j = 0; j < 3; j++) diamond(18, 120 + j * 10, 3, 4, accent)
    return
  }
  // Edge binding and a second line of contrasting running stitch.
  shape('M-3 225H243V243H-3Z', shade)
  shape('M-3 236H243V243H-3Z', accent)
  thread('M-3 226H243', 2.15)
  c.setLineDash([3, 2.8])
  shape('M4 231H236', null, metallic, 1.15)
  c.setLineDash([])
  if (tile === 2) {
    // A split vane to the right of Pathfinder's satchel.
    shape(
      'M113 220Q143 164 192 151L168 173L184 167L158 191L170 186Q155 209 113 220',
      shade,
      metallic,
      2,
    )
    shape('M119 214Q150 168 177 163Q145 202 119 214', accent)
    shape('M129 214L152 194L148 202L163 191Q156 204 129 214', metallic)
    thread('M104 226Q133 199 167 179', 1.6)
    diamond(176, 206, 4, 9)
  } else if (tile === 3) {
    thread('M18 207Q80 227 144 203')
    shape('M115 152C82 165 101 212 134 189C114 193 105 169 115 152Z', metallic, shade, 1.9)
    diamond(120, 174, 5, 16, accent)
    diamond(134, 161, 2, 5)
    for (let j = 0; j < 5; j++) diamond(45 + j * 21, 216, 3, 5)
  } else if (tile === 4) {
    // Glasswing. Translucent veins in four wings, offset on the navy layer.
    thread('M25 224Q74 198 115 217Q159 232 203 197', 2, accent)
    turn(96, 169, 0.12, () => {
      c.scale(0.92, 1.24)
      for (const sign of [-1, 1]) {
        c.save()
        c.scale(sign, 1)
        shape('M1 0Q8 -36 41 -40Q38 -13 20 -3Q33 4 25 25Q5 22 1 0', '#387489', metallic, 2.5)
        shape('M3 -3Q11 -24 35 -34Q23 -8 3 -3 M4 2Q23 1 22 18Q8 16 4 2', accent)
        thread('M3 -3L26 -15 M4 2L16 12', 1.3)
        c.restore()
      }
      diamond(0, 0, 4, 14)
    })
    diamond(137, 208, 4, 8)
    diamond(146, 198, 2, 4)
  } else if (tile === 6) {
    shape('M32 174L122 218L210 154L195 205L122 239L76 223Z', shade)
    thread('M32 174L122 218L210 154M67 205L122 232L197 189', 2.8)
    diamond(122, 201, 10, 22, accent)
    diamond(122, 201, 5, 15)
  } else if (tile === 7 || tile === 11) {
    const rose = tile === 7
    if (rose) c.transform(-1, 0, 0, 1, 240, 0)
    thread('M30 224C83 190 106 250 153 180Q168 154 201 156', 2.25)
    shape('M61 215Q87 177 112 196Q86 196 61 215M133 208Q175 200 180 168Q151 197 133 208', accent)
    bloom(141, 191, 1.09)
    bloom(178, 153, 0.54)
    if (rose) shape('M97 217L104 200L113 218L102 208L100 229Z', metallic)
    else for (let i = 0; i < 4; i++) diamond(74 + i * 14, 210 - i * 10, 3, 5, accent)
  } else if (tile === 8) {
    // The orbits continue below the edge of the dark velvet.
    for (const r of [42, 51, 69]) {
      const y = 246 - r
      thread(`M${90 - r} 246A${r} ${r} 0 0 1 ${90 + r} 246`, r === 51 ? 2.2 : 1.5)
      diamond(90, y, 3, 5)
    }
    shape('M90 146L96 180L118 186L96 192L90 225L84 192L62 186L84 180Z', metallic, shade, 2)
    diamond(90, 186, 4, 14, accent)
    diamond(142, 195, 4, 9)
    diamond(43, 173, 3, 7)
  } else if (tile === 9) {
    thread('M20 170Q85 237 122 188Q168 221 221 164M122 170V213')
    diamond(122, 168, 6, 11)
    for (let j = 0; j < 2; j++) diamond(80 + j * 79, 205, 5, 10, accent)
  } else if (tile === 10) {
    thread('M30 225Q102 198 123 157Q148 197 198 224', 2)
    sprig(130, 218, 0.37, 0.95)
    diamond(124, 199, 6, 13)
    diamond(124, 216, 3, 5, accent)
  }
}
