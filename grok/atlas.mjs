import { towns } from './settlements.mjs'
import { elevation, landmarks } from './land.mjs'
import { huntReward } from './regions.mjs'

// Relief, roads and ink are static. Only repaint the markers on each world update.
const symbols = {
  Cinderwatch: 'M0 -16 Q4 -3 10 -7 Q15 8 1 13 Q-13 11 -10 -3 L-6 0Z M0 -4 L-4 6 L0 10 L4 6Z',
  'The Pale Keep':
    'M-12 11V-6L-8 -12L-4 -6V-2H-3V-8L0 -15L3 -8V-2H4V-6L8 -12L12 -6V11H3V4Q0 0 -3 4V11Z',
  Blackfen: 'M0 -15L11 -6L8 8L0 14L-8 8L-11 -6Z M-6 -5H6L4 6H-4Z M0 -3L3 3L0 5L-3 3Z',
  'The Red Choir':
    'M-12 -5H-9V5H-12Z M-7 -10H-3V9H-7Z M-1 -15H1V13H-1Z M3 -10H7V9H3Z M9 -5H12V5H9Z',
  'Sunken Abbey': 'M-11 6Q-8 3 -8 -5Q0 -17 8 -5Q8 3 11 6Z M-4 8Q0 15 4 8Z',
  Ashfall: 'M-15 9L-4 -5L0 -2L4 -5L15 9Z M0 -15L3 -10L0 -6L-3 -10Z',
  Frostward:
    'M0 -16L4 -5L12 -9L8 0L12 9L4 5L0 16L-4 5L-12 9L-8 0L-12 -9L-4 -5Z M0 -5L4 0L0 5L-4 0Z',
  Crowspire: 'M0 12L-14 -9L-4 -4L0 -10L4 -4L14 -9Z M0 -3L3 0L0 6L-3 0Z',
  'Saints’ Rest': 'M0 -15L4 -4L15 0L4 4L0 15L-4 4L-15 0L-4 -4Z',
}
const parchment = document.createElement('canvas')
parchment.width = parchment.height = 900
const span = 218
const signal = '#85f1fa'
export const rallying = (hunt) => hunt?.hp > 0 && hunt.contributors > 0
const chart = (v) => (v / span + 0.5) * parchment.width

function engrave() {
  const g = parchment.getContext('2d')
  const w = parchment.width
  const paper = g.createImageData(w, w)
  let seed = 3701
  const random = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296
  for (let j = 0; j < w; j++) {
    const z = (j / w - 0.5) * span
    for (let i = 0; i < w; i++) {
      const x = (i / w - 0.5) * span,
        y = elevation(x, z)
      const slope = elevation(x + 0.6, z + 0.6) - y
      const edge = Math.min(i, j, w - i, w - j) / w
      const contour = Math.abs(y * 2 - Math.round(y * 2)) < 0.032 && Math.abs(y) > 0.01
      const ink =
        1.04 + 0.57 * slope + random() * 0.21 - (contour ? 0.19 : 0) - 0.82 * Math.exp(-32 * edge)
      const frost = Math.min(1, Math.max(0, (-z - 30) / 45))
      const red = Math.min(1, Math.max(0, (x + Math.sin(z * 0.14) * 8) / 47))
      const green = Math.min(1, Math.max(0, -x / 52))
      const k = (j * w + i) * 4
      paper.data[k] = ink * (41 + red * 41 + frost * 18)
      paper.data[k + 1] = ink * (55 + green * 16 + frost * 22 - red * 14)
      paper.data[k + 2] = ink * (63 + frost * 34 - red * 22)
      paper.data[k + 3] = 255
    }
  }
  g.putImageData(paper, 0, 0)
  // Engrave tree stands and ridge lines under the roads and labels.
  g.save()
  g.beginPath()
  g.rect(18, 18, w - 36, w - 36)
  g.clip()
  for (let i = 0; i < 63; i++) {
    const u = random() * w,
      v = random() * w
    if (landmarks.some(([, a, b]) => Math.hypot(u - chart(a), v - chart(b)) < 78)) continue
    for (let j = 0; j < 12; j++) {
      const x = u + random() * 96 - 48,
        z = v + random() * 67 - 33
      const h = random() * 20 + 11
      g.lineWidth = 1.4
      g.strokeStyle = '#0c141787'
      g.fillStyle = x > w * 0.62 ? '#34162487' : '#102323a3'
      g.beginPath()
      for (let l = 0; l < 3; l++) {
        const y = z - l * h * 0.21,
          r = h * (0.3 - 0.05 * l)
        g.moveTo(x - r, y)
        g.lineTo(x, y - h * 0.59)
        g.lineTo(x + r, y)
        g.closePath()
      }
      g.fill()
      g.stroke()
      g.strokeStyle = '#dfc08465'
      g.beginPath()
      g.moveTo(x - h * 0.23, z)
      g.lineTo(x, z - h)
      g.stroke()
    }
  }
  for (let i = 0; i < 150; i++) {
    const t = i * 0.544
    const r = 431 + random() * 60
    const a = 450 + Math.cos(t) * r,
      b = 450 + Math.sin(t) * r
    const h = 23 + random() * 51
    if (landmarks.some(([, x, z]) => Math.hypot(a - chart(x), b - chart(z)) < 58)) continue
    g.fillStyle = '#222633c7'
    g.strokeStyle = '#b7bbbe80'
    g.beginPath()
    g.moveTo(a - h * 0.68, b)
    g.lineTo(a - h * 0.29, b - h * 0.49)
    g.lineTo(a - h * 0.17, b - h * 0.47)
    g.lineTo(a, b - h)
    g.lineTo(a + h * 0.55, b)
    g.fill()
    g.stroke()
    g.fillStyle = '#bac2be80'
    g.beginPath()
    g.moveTo(a, b - h)
    g.lineTo(a + h * 0.23, b - h * 0.45)
    g.lineTo(a + h * 0.1, b - h * 0.57)
    g.lineTo(a - h * 0.12, b - h * 0.4)
    g.fill()
  }
  g.restore()
  g.strokeStyle = '#dac29299'
  for (const inset of [10, 16]) g.strokeRect(inset, inset, w - 2 * inset, w - 2 * inset)
  g.strokeStyle = '#fbd28eaa'
  g.setLineDash([4, 7])
  g.lineWidth = 2
  for (const [, a, b] of landmarks.slice(1)) {
    g.beginPath()
    g.moveTo(w / 2, w / 2)
    g.quadraticCurveTo(chart(a * 0.4 + b * 0.12), chart(b * 0.47 - a * 0.18), chart(a), chart(b))
    g.stroke()
  }
  g.setLineDash([])
  g.translate(450, 102)
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 24 : 47
    g.fillStyle = '#e8c37c99'
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(-8, -8)
    g.lineTo(0, -r)
    g.fill()
    g.lineTo(8, -8)
    g.closePath()
    g.stroke()
    g.rotate(Math.PI / 4)
  }
  g.setTransform(1, 0, 0, 1, 0, 0)
}
let engraved = false
export function drawMap(el, big, state, tracked) {
  if (!engraved) {
    engrave()
    engraved = true
  }
  const g = el.getContext('2d'),
    w = el.width,
    p = state.self
  const scale = w / (big ? span : 80)
  const x = (a) => w / 2 + (a - (big ? 0 : p.x)) * scale,
    z = (b) => w / 2 + (b - (big ? 0 : p.z)) * scale
  g.fillStyle = '#0f171e'
  g.fillRect(0, 0, w, w)
  g.drawImage(parchment, x(-109), z(-109), scale * span, scale * span)
  function dot(d, r, c) {
    g.fillStyle = c
    g.strokeStyle = '#071017'
    g.lineWidth = 2
    g.beginPath()
    g.arc(x(d.x), z(d.z), r, 0, 2 * Math.PI)
    g.fill()
    g.stroke()
  }
  g.textAlign = 'center'
  g.lineJoin = 'round'
  function label(text, u, v, size, color) {
    g.font = size + 'px Garamond'
    g.lineWidth = 7
    g.strokeStyle = '#080e16ea'
    g.strokeText(text, u, v)
    g.fillStyle = color
    g.fillText(text, u, v)
  }
  if (tracked) {
    g.setLineDash([8, 7])
    g.lineWidth = 3
    g.strokeStyle = '#ffdd91'
    g.beginPath()
    g.moveTo(x(p.x), z(p.z))
    g.lineTo(x(tracked.x), z(tracked.z))
    g.stroke()
    g.setLineDash([])
  }
  for (const e of state.enemies) if (e.hp) dot(e, e.kind === 'king' ? 10 : 7, '#fa6a4e')
  for (const e of state.players) if (e.hp) dot(e, 6, '#80e9ff')
  for (const town of towns.slice(1)) {
    dot(town, big ? 10 : 6, '#a1ffce')
    if (big) label(town.name, x(town.x), z(town.z) + 28, 19, '#afffce')
  }
  for (const [name, a, b] of landmarks) {
    const hunt = state.hunts.find((h) => h.region === name)
    const lit = hunt?.earned
    const active = rallying(hunt)
    const u = x(a),
      v = z(b),
      color = active ? signal : lit ? '#87e8cd' : hunt ? '#f1c778' : '#eee3c8'
    g.save()
    g.translate(u, v)
    if (active) {
      // Leave room for both the landmark and the travel ring.
      const r = big ? 34 : 21
      g.strokeStyle = signal
      g.lineWidth = big ? 4 : 3
      g.shadowColor = '#18edff'
      g.shadowBlur = 10
      for (let i = 0; i < 4; i++) {
        g.beginPath()
        g.arc(0, 0, r, -0.52, 0.52)
        g.stroke()
        g.rotate(Math.PI / 2)
      }
      g.shadowBlur = 0
    }
    if (hunt && tracked?.id === hunt.id) {
      g.strokeStyle = '#ffedb4'
      g.lineWidth = 3
      g.beginPath()
      g.arc(0, 0, big ? 26 : 15, 0, Math.PI * 2)
      g.stroke()
    }
    if (big) {
      g.lineWidth = 2
      g.fillStyle = '#10151e'
      g.strokeStyle = color
      g.beginPath()
      g.arc(0, 0, 20, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.fillStyle = color
      const icon = lit ? 'M-12 -1L-8 -5L-3 1L9 -10L13 -6L-3 10Z' : symbols[name]
      g.fill(new Path2D(icon), 'evenodd')
    } else {
      g.rotate(Math.PI / 4)
      const r = 6
      g.fillStyle = '#161921'
      g.fillRect(-r, -r, r * 2, r * 2)
      g.strokeStyle = color
      g.lineWidth = 3
      g.strokeRect(-r, -r, r * 2, r * 2)
      g.fillStyle = color
      g.fillRect(-r / 2, -r / 2, r, r)
    }
    g.restore()
    if (big) label(name, u, v + 47, 31, color)
  }
  dot(p, 11, '#fffae8')
  label('N', big ? w / 2 : 150, big ? 40 : 27, 24, '#f8d99d')
}

export function huntList(root, state, watch, start, review) {
  const list = document.createElement('div')
  list.id = 'hunts'
  const heading = document.createElement('h3')
  heading.tabIndex = -1
  const key = document.createElement('span')
  key.textContent = 'Captain XP → level after a credited kill. Linked assists earn base XP only.'
  list.append(heading, key)
  const rows = new Map()
  for (const hunt of state.hunts) {
    const item = document.createElement(watch ? 'div' : 'button')
    item.className = 'hunt'
    const name = document.createElement('strong')
    const region = document.createElement('span')
    const award = document.createElement('em')
    const health = document.createElement('span')
    health.className = 'vitality'
    const prize = document.createElement('span')
    prize.className = 'prize'
    const breakdown = document.createElement('span')
    const level = document.createElement('b')
    prize.append(breakdown, level)
    const report = document.createElement('div')
    report.className = 'report'
    const party = document.createElement('span')
    const danger = document.createElement('b')
    danger.textContent = 'Charged'
    report.append(party, danger)
    name.textContent = hunt.name
    region.textContent = hunt.region + ' · Lv ' + hunt.level
    if (!watch) {
      item.onclick = () => start(hunt)
      item.title = 'Travel to ' + hunt.region
    }
    item.append(name, region, award, health, prize, report)
    list.append(item)
    let crossing
    if (!watch && review) {
      crossing = document.createElement('button')
      crossing.className = 'road-review'
      crossing.textContent = 'Review crossing'
      crossing.setAttribute('aria-label', 'Review crossing to ' + hunt.name)
      crossing.onclick = event => review(hunt.id, event)
      list.append(crossing)
    }
    rows.set(hunt.id, { crossing, item, award, breakdown, level, health, report, party, danger })
  }
  root.append(list)

  // Update in place. A poll must not steal focus or replace a pressed button.
  function refresh({ self, hunts, battle, tactics }) {
    const count = hunts.filter((h) => h.earned).length
    heading.textContent = 'Regional hunts · ' + count + ' / ' + hunts.length
    for (const h of hunts) {
      const { crossing, item, award, breakdown, level, health, report, party, danger } = rows.get(h.id)
      if (crossing) crossing.hidden = !self.hp || !!battle || !h.hp || !tactics?.crossings?.[h.id]
      if (!watch) item.disabled = !self.hp
      item.classList.toggle('earned', h.earned)
      const reward = huntReward(h, self.xp)
      award.textContent = '+' + reward.total + ' XP'
      breakdown.textContent = reward.base + ' base' +
        (h.earned ? ' · ✓ Trophy' : ' + ' + reward.bonus + ' first clear')
      level.textContent = '→ Lv ' + reward.level
      const active = rallying(h)
      item.classList.toggle('rally', active)
      health.textContent = h.respawnMs
        ? 'Returns in ' + Math.ceil(h.respawnMs / 1000) + 's'
        : h.maxHp
          ? h.hp + ' / ' + h.maxHp + ' HP'
          : ''
      danger.textContent = h.guardCallMs > 0 ? 'Guard requested · Charged' : 'Charged'
      danger.hidden = !h.charged
      report.hidden = !active && !h.charged
      const group = h.contributors + (h.contributors === 1 ? ' hunter' : ' hunters')
      const credit = h.creditMs > 0 ? ' · Credit ' + Math.ceil(h.creditMs / 1000) + 's' : ''
      party.textContent = active ? group + credit : ''
      item.style.setProperty('--remaining', h.maxHp ? (100 * h.hp) / h.maxHp + '%' : '0%')
    }
  }
  refresh(state)
  return refresh
}
