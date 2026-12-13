// npm run build:grok && node proof/linked-watchfire.mjs [./accept.mjs]
// Optional local module exports default async ({ origin, id, part, replay }) => ...
// Await the browser's work here. The public captain watch ends with this callback.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { battleScenes } from '../grok/battle-index.mjs'
import { decisionBy } from '../grok/decisions.mjs'
import { startNativeWorker } from './native-worker.mjs'

export async function runLinkedLesson(kind, callback) {
  assert.ok(['shelter', 'flare'].includes(kind), 'Choose shelter or flare')
  if (callback !== undefined) assert.equal(typeof callback, 'function')
  let cleanup
  const client = new Client({ name: 'linked-watchfire', version: '1' })
  try {
    const { origin } = await startNativeWorker(
      { after(fn) { cleanup = fn } }, 'grok/worker.mjs', 'grok/wrangler.jsonc'
    )
    const url = new URL('/mcp?world=v1', origin)
    assert.equal(url.hostname, '127.0.0.1')
    await client.connect(new StreamableHTTPClientTransport(url))
    const recording = await journey(client, kind)
    await callback?.({ origin, ...recording })
  } finally {
    try { await client.close() } finally { await cleanup?.() }
  }
}

async function journey(client, kind) {
  async function call(name, args) {
    const reply = await client.callTool({ name, arguments: args })
    assert.ok(!reply.isError, [kind, name, args.action, args.rev].join(' '))
    return reply.structuredContent
  }
  async function enter(name, party) {
    const hero = await call('enter_world', { name, role: 'warden', party })
    return { token: hero.token, expectedHero: hero.self.id }
  }
  const guest = await enter('Ironwright', [])
  const first = await enter('Watchtower', ['Ironwright'])
  const marshal = await enter('Marshal', ['Pathfinder', 'Ironwright'])
  const inspect = auth => call('inspect_world', auth)
  const watch = auth => call('watch_world', { id: auth.expectedHero, replay: true })

  let captain = first
  let state = await inspect(captain)
  async function act(action, args = {}) {
    const rev = state.self.rev
    const seat = state.battle && state.party[state.battle.slot]
    await delay(state.tactics.cooldownMs + 45)
    const command = { action, rev, ...args }
    if (seat?.controlled) {
      assert.equal(seat.name, 'Ironwright')
      state = await call('companion_turn', { ...guest, captain: captain.expectedHero, ...command })
    } else {
      state = await call('act_in_world', { ...captain, ...command })
    }
    assert.ok(state.self.id === captain.expectedHero)
    assert.equal(state.self.rev, rev + 1)
  }
  const assign = () => act('assign', { member: 'Ironwright', controller: guest.expectedHero })
  const move = (x, z) => act('move', { x, z })
  async function engage(target) {
    if (!state.battle) await act('engage', { target })
    assert.equal(state.battle.target, target)
  }

  // Match each personal payment to a linked decision on the first captain.
  // The guest never travels, claims a trophy or spends a personal turn.
  await assign()
  let own = await inspect(guest)
  assert.equal(own.self.xp, 0)
  for (const [target, total] of [['e-0', 25], ['e-2', 50], ['e-39', 100]]) {
    if (target === 'e-2') await move(-9, 3)
    if (target === 'e-39') {
      await move(0, 0)
      await act('rest')
      for (let i = 0; i < 3; i++) await move(0, -36)
    }
    await engage(target)
    for (let i = 0; state.battle && i < 10; i++) await act('strike', { target })
    assert.ok(!state.battle)
    own = await inspect(guest)
    const paid = own.tactics.assists[0]
    assert.ok(paid.captain === first.expectedHero)
    const row = (await watch(first)).replay.find(r => r.before.rev === paid.rev)
    assert.equal(decisionBy(row), 'linked')
    assert.equal(row.member.name, 'Ironwright')
    assert.equal(row.action, 'strike')
    assert.equal(paid.action, row.action)
    assert.equal(row.foe.id, target)
    assert.equal(paid.earned, 25 * row.foe.level)
    assert.equal(paid.total, total)
    assert.equal(own.self.xp, total)
    assert.equal(own.self.kills, 0)
    assert.equal(own.self.rev, 0)
  }
  assert.equal(own.town, 'Cinderwatch')
  assert.equal(own.self.level, 3)
  assert.ok(own.tactics.watchfire.canTrain)
  await call('act_in_world', { ...guest, action: 'train', watchfire: kind, rev: own.self.rev })
  const saved = await inspect(guest)
  const lesson = saved.tactics.watchfire
  assert.equal(lesson.kind, kind)
  assert.equal(saved.self.xp, 100)
  assert.equal(saved.self.rev, 1)

  // Marshal and Pathfinder take the first two turns. Only Ironwright can
  // combine its private lesson with this captain's current charged Guard.
  captain = marshal
  state = await inspect(captain)
  await assign()
  for (let i = 0; i < 4; i++) await move(-48, -4)
  const target = 'e-40'
  const lantern = view => view.enemies.find(e => e.id === target)
  await engage(target)
  await act('strike', { target })
  await act('strike', { target })
  const before = await watch(captain)
  const charge = lantern(before).forecast
  assert.equal(before.battle.turn, 3)
  assert.ok(charge.charged && charge.guardBasis && !before.tactics.watchfire)
  assert.equal(charge.incomingDamage, 24)
  assert.equal(charge.guardedDamage, 6)
  await act('guard', { signal: { ...charge.guardBasis, kind, learnedRev: lesson.learnedRev } })

  const ready = lantern(state).forecast
  const shelter = kind === 'shelter'
  assert.equal(state.battle.slot, 0)
  assert.equal(state.battle.setup, shelter ? 'cover' : undefined)
  assert.equal(ready.incomingDamage, 12)
  if (shelter) assert.equal(ready.attackCounterDamage, 6)
  else {
    assert.ok(lantern(state).markedMs > 0)
    assert.equal(ready.unmarkedStrikeDamage, 12)
  }
  await act('strike', { target, delivery: 'measured' })
  assert.equal(state.battle.turn, 5)
  assert.equal(state.battle.setup, undefined)
  const final = await inspect(guest)
  assert.ok(final.self.id === guest.expectedHero && final.self.rev === 1 && final.self.xp === 100)

  // Only public history crosses the callback boundary. Never forward the
  // private inspection, raw SDK result, quote or a guest's identity.
  const { replay } = await watch(captain)
  const [guard, strike] = replay.slice(-2)
  assert.equal(decisionBy(guard), 'linked')
  assert.equal(guard.member.name, 'Ironwright')
  assert.equal(guard.action, 'guard')
  assert.equal(guard.turn, 3)
  assert.equal(guard.signal, kind)
  assert.equal(guard.response.foe.id, target)
  assert.equal(guard.response.damage, charge.guardedDamage)
  assert.equal(guard.before.hp - guard.after.hp, guard.response.damage)
  assert.equal(guard.setup, shelter ? 'cover' : undefined)
  assert.equal(strike.before.rev, guard.after.rev)
  assert.equal(decisionBy(strike), 'captain')
  assert.equal(strike.member.name, 'Marshal')
  assert.equal(strike.turn, 4)
  assert.equal(strike.action, 'strike')
  assert.equal(strike.delivery, 'measured')
  assert.equal(strike.foe.id, target)
  assert.equal(strike.foe.hp, guard.response.foe.hp)
  assert.ok(strike.foe.hp > strike.damage)
  assert.equal(strike.damage, ready.strikeDamage)
  assert.equal(strike.damage, shelter ? 12 : 16)
  assert.equal(strike.counter, shelter ? 6 : 12)
  assert.equal(strike.before.hp - strike.after.hp, strike.counter)
  assert.equal(strike.applied, guard.setup)
  const part = battleScenes(replay).at(-1)
  assert.equal(part.to, replay.length - 1)
  assert.equal(part.to - part.from, 3)
  const text = JSON.stringify(replay)
  for (const auth of [first, marshal, guest])
    assert.ok(!text.includes(auth.token) && !text.includes(auth.expectedHero), 'Private replay data')
  assert.ok(!/learnedRev|binding|controllers|guardBasis|token|expectedHero/.test(text), 'Private fields')
  console.log(kind, '· Ironwright 100 XP · charged Guard −6 HP · Marshal Strike', strike.damage, '· counter', strike.counter)
  return { id: marshal.expectedHero, part, replay }
}

if (import.meta.main) {
  const [file, ...extra] = process.argv.slice(2)
  assert.equal(extra.length, 0, 'Pass only one optional local acceptance module')
  const callback = file ? (await import(pathToFileURL(file))).default : undefined
  if (file) assert.equal(typeof callback, 'function', 'Expected a default callback export')
  for (const kind of ['shelter', 'flare']) await runLinkedLesson(kind, callback)
}
