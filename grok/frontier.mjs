import './world.css'
import { stage } from './stage.mjs'
import { landmarks, place } from './land.mjs'
import { pilots, expedition } from './pilots.mjs'

const $ = (id) => document.getElementById(id)
const parentCard = parent !== window
const buttons = [...document.querySelectorAll('[data-act]')]
const limit = (v) => Math.max(-100, Math.min(100, v))
let roster = pilots,
  index = 0,
  token = '',
  watch = '',
  snapshot = null,
  locked = false,
  focus = '',
  generation = 0,
  lastEvent = 0,
  ready = 0
let timer,
  pending,
  keys = new Set(),
  noticeTimer
const storage = {
  get(k) {
    try {
      return localStorage.getItem('frontier:' + k)
    } catch {
      return null
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('frontier:' + k, v)
    } catch {
      notice('Storage unavailable. This session will reset on reload.')
    }
  },
}
function notice(text) {
  clearTimeout(noticeTimer)
  $('notice').hidden = false
  $('notice').textContent = text
  noticeTimer = setTimeout(() => ($('notice').hidden = true), 3700)
}
function dialog(title, ...lines) {
  $('heading').textContent = title
  $('copy').replaceChildren()
  for (const line of lines) {
    const p = document.createElement('p')
    p.textContent = line
    $('copy').append(p)
  }
  $('panel').showModal()
}
function option(text, fn) {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = fn
  $('copy').append(b)
  return b
}
$('close').onclick = () => $('panel').close()
$('help').onclick = () =>
  dialog(
    'The Ashen Marches',
    'Play with Grok Bot prepares a quest for your primary Bot. Send it in Grok to have the Bot choose its own route, fights and rests. Follow its watch link.',
    'Enter world gives you a separate hero saved in this browser. Move with WASD or tap the ground. Drag to orbit, use the map to travel, or tap a creature to approach.',
    'Strike deals damage. Mark weakens a foe for 8 seconds. Guard reduces the next retaliation. Rest heals or revives. Allies who help take down a foe share XP. Each 50 XP raises your level.',
  )
function loadRoster() {
  const raw = location.hash.slice(1)
  if (!raw.startsWith('fleet=')) return
  try {
    const entries = JSON.parse(decodeURIComponent(raw.slice(6)))
    const projected = entries.slice(0, pilots.length).map(([i, label]) => {
      if (!Number.isInteger(i) || !pilots[i] || typeof label !== 'string') throw Error()
      return { ...pilots[i], label: label.slice(0, 38) }
    })
    if (projected.length) roster = projected
  } catch {
    notice('Invalid local roster. Showing default adventurers.')
  }
}
let world
try {
  world = stage($('view'), $('labels'), onPoint)
} catch (err) {
  console.warn('3D unavailable', err)
}
if (!world) notice('WebGL 2 unavailable. Use the world map to travel.')
function select(i) {
  index = (i + roster.length) % roster.length
  const p = roster[index]
  $('name').textContent = p.label || p.name
  $('class').textContent = (p.label ? p.name + ' · ' : '') + p.role
  $('style').textContent = p.style
  $('join').textContent = storage.get(p.name) ? 'Resume' : 'Enter world'
  world?.roster(p.role, p.name)
}
$('prev').onclick = () => select(index - 1)
$('next').onclick = () => select(index + 1)
$('roster').onclick = () => {
  dialog('Adventurers')
  roster.forEach((p, i) => {
    const row = option(p.label || p.name, () => {
      $('panel').close()
      select(i)
    })
    row.className = 'seat'
    const role = document.createElement('span')
    role.textContent = p.role
    row.append(role)
  })
}
$('launch').onclick = () => {
  const prompt = expedition(roster[index])
  dialog(
    'Play with Grok Bot',
    'Your primary Bot will choose its own moves. Send the prepared quest in Grok Bot. To use another Bot, copy the quest to its chat.',
    'The Agenturers connector must be enabled. In Connect apps, add a Remote HTTPS connector with this URL.',
    'https://agenturers-grok.mitchellknoth.workers.dev/mcp',
  )
  const a = document.createElement('a')
  a.href = 'grokbot://app/v1/prompt?text=' + encodeURIComponent(prompt)
  a.textContent = 'Open Grok Bot'
  a.className = 'gold'
  $('copy').append(a)
  option('Copy quest', async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      $('panel').close()
      notice('Quest copied')
    } catch {
      dialog('Quest', prompt)
    }
  })
}
function distance(d) {
  return Math.hypot(snapshot.self.x - d.x, snapshot.self.z - d.z)
}
function enemies() {
  return snapshot.enemies.filter((d) => d.hp).sort((a, b) => distance(a) - distance(b))
}
function current() {
  return enemies().find((e) => e.id === focus)
}
function range() {
  return { warden: 10, seer: 14, ranger: 18 }[snapshot.self.role]
}
function setTarget(d, aim, rendered = false) {
  focus = d?.id || ''
  $('focus').hidden = !d
  if (d) {
    const n = Math.ceil(distance(d))
    $('target').textContent = d.name + '  ·  Lv ' + d.level + '  ·  ' + d.hp + ' HP  ·  ' + n + 'm  ›'
    $('enemy').max = d.maxHp
    $('enemy').value = d.hp
    if (aim) world?.aim(d)
  }
  if (!rendered) world?.setWorld(snapshot, focus, [])
}
function update(s) {
  const before = snapshot?.self
  const { self, players, enemies: foes, events } = s
  snapshot = { self, players, enemies: foes, events, actions: s.actions }
  const fresh = before ? events.filter((e) => Number(e.id) > lastEvent) : []
  lastEvent = Math.max(lastEvent, ...events.map((e) => Number(e.id)))
  $('select').hidden = true
  $('game').hidden = false
  $('realm').classList.add('playing')
  $('hero').textContent = self.name
  $('level').textContent = self.level
  $('health').textContent = self.hp + ' / ' + self.maxHp + ' HP'
  $('life').max = self.maxHp
  $('life').value = self.hp
  $('xp').value = self.xp % 50
  $('progress').textContent = (self.xp % 50) + ' / 50 XP · ' + self.kills + ' slain'
  $('zone').textContent = place(self.x, self.z)
  $('near').textContent = players.length + ' nearby · ' + Math.round(self.x) + ', ' + Math.round(self.z)
  $('action').hidden = !!watch
  $('exit').hidden = parentCard
  $('share').hidden = parentCard
  $('hint').textContent = watch
    ? 'Spectating · Drag to orbit'
    : self.hp
      ? 'Tap to travel · Drag to look · Map to explore'
      : 'Rest to revive at Cinderwatch'
  const aimed = watch && fresh.findLast((e) => e.actor === self.id && e.target !== self.id)
  const chosen = (aimed && foes.find((e) => e.id === aimed.target && e.hp)) || current() || enemies()[0]
  focus = chosen?.id || ''
  world?.setWorld(snapshot, focus, fresh)
  setTarget(
    chosen,
    !before || !!(watch && fresh.some((e) => e.actor === self.id && e.action === 'strike')),
    true,
  )
  const own = fresh.filter((e) => e.actor === self.id || e.target === self.id)
  if (!before) $('readout').textContent = watch ? 'Watching ' + self.name : 'Find a foe in the Marches'
  if (own.length) {
    const lines = own
      .filter((e) => e.action !== 'move')
      .slice(-2)
      .map((e) =>
        e.action === 'rest'
          ? 'Rest · +' + e.amount + ' HP'
          : e.action === 'guard'
            ? 'Guard raised'
            : e.target === self.id
              ? '−' + e.amount + ' HP'
              : e.action + ' · ' + e.amount + ' damage',
      )
    $('readout').textContent = lines.join('   /   ') || place(self.x, self.z)
  }
  if (before && self.xp > before.xp) {
    const level = self.level > before.level
    $('readout').textContent =
      'Victory · +' + (self.xp - before.xp) + ' XP' + (level ? ' · Level ' + self.level : '')
    if (level) world?.cue('level')
  }
  if (!self.hp) $('readout').textContent = 'Fallen in ' + place(self.x, self.z)
  drawMap($('radar'), false)
  if ($('atlas')) drawMap($('atlas'), true)
  controls()
}
function controls() {
  for (const b of buttons) {
    const type = b.dataset.act
    b.disabled =
      locked ||
      performance.now() < ready ||
      !snapshot?.actions.includes(type) ||
      (['strike', 'mark'].includes(type) && !current())
    if (type === 'rest') b.lastChild.textContent = snapshot?.self.hp ? 'Rest' : 'Revive'
  }
}
async function request(path, body = {}) {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = 'Bearer ' + token
  const result = await fetch('/world/' + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
  })
  const data = await result.json()
  if (!result.ok)
    throw Object.assign(Error(data.error || 'World unavailable'), { status: result.status })
  return data
}
async function enter() {
  if (locked) return
  const p = roster[index],
    g = ++generation
  token = storage.get(p.name) || ''
  locked = true
  $('join').disabled = true
  try {
    const s = token ? await request('look') : await request('join', { name: p.name, role: p.role })
    if (g !== generation) return
    if (s.token) {
      token = s.token
      storage.set(p.name, token)
    }
    update(s)
    poll()
  } catch (err) {
    if (err.status === 401) {
      storage.set(p.name, '')
      select(index)
      notice('That save has expired. Enter again for a new hero.')
    } else notice(err.message)
  } finally {
    locked = false
    $('join').disabled = false
    controls()
  }
}
$('join').onclick = enter
$('exit').onclick = () => {
  clearTimeout(timer)
  generation++
  pending = null
  keys.clear()
  snapshot = null
  token = ''
  watch = ''
  focus = ''
  lastEvent = 0
  locked = false
  $('game').hidden = true
  $('select').hidden = false
  $('realm').classList.remove('playing')
  history.replaceState(null, '', location.pathname + location.hash)
  select(index)
}
async function refresh() {
  const g = generation
  if (parentCard) {
    send('tools/call', { name: 'watch_world', arguments: { id: watch } }, ++seq)
    return
  }
  const data = watch ? await request('watch', { id: watch }) : await request('look')
  if (g === generation && (!snapshot || data.self.rev >= snapshot.self.rev)) update(data)
}
function poll() {
  clearTimeout(timer)
  const g = generation
  timer = setTimeout(
    async () => {
      try {
        if (!document.hidden && !locked) await refresh()
      } catch {
        notice('Reconnecting to the Marches…')
      }
      if (g === generation) poll()
    },
    parentCard ? 3000 : 2200,
  )
}
async function act(action, params = {}) {
  if (watch || locked || !snapshot || !snapshot.actions.includes(action)) return
  if (performance.now() < ready) {
    notice('Recovering…')
    return
  }
  const g = generation
  locked = true
  controls()
  try {
    const s = await request('act', { action, rev: snapshot.self.rev, ...params })
    if (g !== generation) return
    ready = performance.now() + (s.self.hp ? 325 : 3000)
    setTimeout(controls, s.self.hp ? 340 : 3010)
    update(s)
    poll()
  } catch (err) {
    if (g !== generation) return
    pending = null
    notice(err.message)
    try {
      await refresh()
    } catch {
      notice('Waiting for world connection')
    }
  } finally {
    if (g === generation) {
      locked = false
      controls()
    }
  }
}
function fight(type) {
  if (!snapshot || watch) return
  pending = null
  const d = current()
  if (type === 'strike' || type === 'mark') {
    if (!d) return
    if (distance(d) > range()) {
      onPoint(d)
      notice('Closing the distance. Choose your move when in range.')
      return
    }
    world?.aim(d)
    act(type, { target: d.id })
  } else act(type)
}
for (const b of buttons) b.onclick = () => fight(b.dataset.act)
$('target').onclick = () => {
  const list = enemies()
  setTarget(list[(list.findIndex((e) => e.id === focus) + 1) % list.length], true)
}
function onPoint(d) {
  if (!snapshot || !snapshot.self.hp) return
  if (d.kind) {
    setTarget(d, true)
    if (distance(d) < range()) {
      pending = null
      return
    }
  }
  if (!watch) pending = { x: limit(d.x), z: limit(d.z) }
}
const directions = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']
document.onkeydown = (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || $('panel').open || watch) return
  const k = e.key.toLowerCase()
  if (!snapshot) {
    if (k === 'arrowright') select(index + 1)
    if (k === 'arrowleft') select(index - 1)
    return
  }
  if (directions.includes(k)) {
    e.preventDefault()
    keys.add(k)
    pending = null
  }
  if (!e.repeat && /^[1-4]$/.test(k)) buttons[Number(k) - 1].click()
  if (k === 'm') $('map').click()
  if (k === 'escape') pending = null
}
document.onkeyup = (e) => keys.delete(e.key.toLowerCase())
window.onblur = () => keys.clear()
setInterval(() => {
  if (
    !snapshot ||
    watch ||
    document.hidden ||
    locked ||
    $('panel').open ||
    !snapshot.self.hp ||
    performance.now() < ready
  )
    return
  const p = snapshot.self
  if (keys.size) {
    const has = (a, b) => Number(keys.has(a) || keys.has(b))
    const u = has('d', 'arrowright') - has('a', 'arrowleft'),
      v = has('s', 'arrowdown') - has('w', 'arrowup')
    const a = world?.yaw || 0,
      c = Math.cos(a),
      s = Math.sin(a)
    if (u || v) act('move', { x: limit(p.x + 4 * (u * c + v * s)), z: limit(p.z + 4 * (v * c - u * s)) })
  } else if (pending) {
    const dist = distance(pending)
    if (dist < 0.05) {
      pending = null
      return
    }
    const t = Math.min(1, 5 / dist)
    act('move', { x: p.x + (pending.x - p.x) * t, z: p.z + (pending.z - p.z) * t })
  }
}, 70)
function drawMap(el, big) {
  const ctx = el.getContext('2d'),
    w = el.width
  const p = snapshot.self,
    span = big ? 218 : 80
  const scale = (v, base) => ((v - (big ? 0 : base)) / span + 0.5) * w
  const x = (a) => scale(a, p.x),
    z = (b) => scale(b, p.z)
  ctx.fillStyle = '#101821'
  ctx.fillRect(0, 0, w, w)
  ctx.strokeStyle = '#3d4547'
  ctx.lineWidth = 1
  for (let j = -100; j <= 100; j += 10) {
    ctx.beginPath()
    ctx.moveTo(x(j), z(-100))
    ctx.lineTo(x(j), z(100))
    ctx.moveTo(x(-100), z(j))
    ctx.lineTo(x(100), z(j))
    ctx.stroke()
  }
  function dot(a, b, r, c) {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(x(a), z(b), r, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.textAlign = 'center'
  ctx.font = '21px Garamond'
  for (const [name, a, b] of landmarks) {
    dot(a, b, 7, '#c69b5a')
    if (big) ctx.fillText(name, x(a), z(b) + 27)
  }
  for (const e of snapshot.enemies) if (e.hp) dot(e.x, e.z, e.kind === 'king' ? 11 : 7, '#ff664a')
  for (const e of snapshot.players) dot(e.x, e.z, 6, '#63d6ff')
  dot(p.x, p.z, 10, '#fff9ca')
  ctx.fillStyle = '#ffdaa4'
  ctx.fillText('N', w / 2, 22)
}
$('map').onclick = () => {
  dialog(
    'The Ashen Marches',
    watch ? 'Following ' + snapshot.self.name : 'Tap a destination to travel. Press Escape to stop.',
  )
  const map = document.createElement('canvas')
  map.id = 'atlas'
  map.width = map.height = 720
  $('copy').append(map)
  drawMap(map, true)
  map.onclick = (e) => {
    if (watch) return
    const r = map.getBoundingClientRect()
    onPoint({
      x: ((e.clientX - r.left) / r.width - 0.5) * 218,
      z: ((e.clientY - r.top) / r.height - 0.5) * 218,
    })
    $('panel').close()
  }
  option('Return to world', () => $('panel').close())
}
$('share').onclick = async () => {
  const link = location.origin + '/?watch=' + encodeURIComponent(snapshot.self.id)
  try {
    await navigator.clipboard.writeText(link)
    notice('Public watch link copied')
  } catch {
    dialog('Watch link', link)
  }
}
let seq = 0,
  lastResponse = 0
const send = (method, params, id) =>
  parent.postMessage({ jsonrpc: '2.0', method, params, ...(id == null ? {} : { id }) }, '*')
if (parentCard) {
  $('realm').classList.add('embed')
  $('select').hidden = true
  window.addEventListener('message', (event) => {
    const m = event.data
    if (event.source !== parent || m?.jsonrpc !== '2.0') return
    if (m.id === 'init' && m.result) {
      send('ui/notifications/initialized', {})
      new ResizeObserver(() =>
        send('ui/notifications/size-changed', { height: $('realm').offsetHeight }),
      ).observe($('realm'))
    }
    const initial = m.method === 'ui/notifications/tool-result'
    const data = (initial ? m.params : m.result)?.structuredContent
    if (!data?.self?.id || !Array.isArray(data.events)) return
    if (initial) {
      if (watch) return
      watch = data.self.id
      poll()
    } else {
      if (
        !watch ||
        data.self.id !== watch ||
        !Number.isInteger(m.id) ||
        m.id <= lastResponse ||
        m.id > seq ||
        data.self.rev < snapshot.self.rev
      )
        return
      lastResponse = m.id
    }
    update(data)
  })
  send(
    'ui/initialize',
    {
      appInfo: { name: 'Agenturers', version: '2.0.0' },
      appCapabilities: {},
      protocolVersion: '2026-01-26',
    },
    'init',
  )
} else {
  loadRoster()
  watch = new URL(location.href).searchParams.get('watch') || ''
  if (watch) {
    $('select').hidden = true
    refresh()
      .then(poll)
      .catch(() => {
        $('exit').click()
        notice('No adventurer found for that watch link.')
      })
  } else select(0)
}
