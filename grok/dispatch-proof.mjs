// Run against a fresh local Worker. Separate SDK clients stand in for private
// Bot conversations. Each guest receives only the captain's public hero ID.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { pilots } from './pilots.mjs'
import { expeditionPlan, expeditionProgress, chooseSeatGoal } from './expedition.mjs'
import { setupOrder } from './party-links.mjs'
import { turnOrder } from './orders.mjs'

const url = new URL('/mcp?world=v1', process.env.WORLD_URL || 'http://127.0.0.1:4173')
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname))
const clients = []
async function create(member, party = []) {
  const { name, role } = member
  let client
  async function connect() {
    await client?.close()
    client = new Client({ name: 'test-' + name, version: '1' })
    clients.push(client)
    await client.connect(new StreamableHTTPClientTransport(url))
  }
  await connect()
  async function call(tool, args) {
    const response = await client.callTool({ name: tool, arguments: args })
    assert.ok(!response.isError, response.content[0]?.text)
    return response.structuredContent
  }
  const joined = await call('enter_world', { name, role, party })
  const id = joined.self.id
  const auth = { token: joined.token, expectedHero: id }
  const inspect = () => call('inspect_world', auth)
  const watch = (captain) => call('watch_world', { id: captain, replay: true })
  const wait = (baseline) => call('await_party_turn', { ...auth, ...baseline })
  async function act(captain, action, extra, ready) {
    const owner = captain === id
    const state = ready ?? (owner ? await inspect() : await watch(captain))
    if (!owner) {
      assert.equal(state.party[state.battle.slot].name, name)
      assert.ok(turnOrder(state).includes(name))
      assert.equal(state.tactics.controllers, undefined)
    }
    await delay(state.tactics.cooldownMs + 20)
    const args = { ...auth, action, rev: state.self.rev, ...extra }
    if (ready?.expedition) args.expedition = ready.expedition
    if (!owner) args.captain = captain
    const tool = owner ? 'act_in_world' : 'companion_turn'
    const result = await call(tool, args)
    assert.equal(result.self.rev, state.self.rev + 1)
    assert.equal(result.self.id, captain)
    assert.equal(result.token, undefined)
    if (!owner) assert.equal(result.tactics.controllers, undefined)
    const retry = await call(tool, args)
    assert.deepEqual(retry.self, result.self)
    return result
  }
  return { name, id, connect, inspect, watch, act, wait }
}

try {
  const group = [pilots[4], pilots[2], pilots[1]]
  const leader = await create(
    pilots[0],
    group.map((p) => p.name),
  )
  const seats = [leader]
  const play = (action, extra) => leader.act(leader.id, action, extra)
  for (const p of group) seats.push(await create(p))
  // Rehearse the actual watcher draft. Disconnect after the first assignment
  // and regenerate from public state, without copying the existing grant.
  const grants = {}
  for (const [start, count] of [[0, 1], [1, 2]]) {
    const view = await seats[1].watch(leader.id)
    assert.equal(view.tactics.controllers, undefined)
    const draft = setupOrder(view, seats.slice(start + 1).map(bot => bot.id))
    assert.ok(draft.includes('expectedHero="' + leader.id + '"'))
    assert.ok(draft.includes('Start rev=' + start + '.'))
    if (start) assert.ok(!draft.includes(seats[1].id))
    const pairs = [...draft.matchAll(/(\w+)=(p-[a-f0-9-]+)/g)]
    assert.equal(pairs.length, 3 - start)
    for (const [i, [, member, controller]] of pairs.slice(0, count).entries()) {
      const before = await leader.inspect()
      assert.equal(before.self.rev, start + i)
      assert.equal(before.town, view.town)
      assert.equal(before.self.id, leader.id)
      assert.ok(before.self.hp && !before.battle)
      assert.deepEqual(before.party.map(({name, role}) => [name, role]),
        view.party.map(({name, role}) => [name, role]))
      assert.deepEqual(before.tactics.controllers, grants)
      assert.equal(member, seats[start + i + 1].name)
      assert.equal(controller, seats[start + i + 1].id)
      assert.ok(!before.party.find(p => p.name === member).controlled)
      await leader.act(leader.id, 'assign', { member, controller }, before)
      grants[member] = controller
    }
    await leader.connect()
    assert.deepEqual((await leader.inspect()).tactics.controllers, grants)
  }
  if (process.argv.includes('--concurrent')) {
    const plan = expeditionPlan(await leader.inspect())
    chooseSeatGoal(plan, true)
    const { captain, startRev, startKills } = plan
    const baseline = { captain, startRev, startKills }
    // No scheduler chooses who acts. Each independent client knows only the
    // public start counters and its own save, and sees the others via the room.
    const records = await Promise.all(seats.map((bot) => adventure(bot, baseline)))
    const turns = records.flat().sort((a, b) => a.rev - b.rev)
    const final = await leader.inspect()
    const observed = await seats[1].watch(captain)
    const progress = expeditionProgress(plan, observed)
    assert.equal(progress.end, 'Two victories')
    // Count the guest clients' own accepted actions, independent of replay
    // projections. Every controlled seat here is played by its linked Bot.
    const linked = records.slice(1).reduce((n, actions) => n + actions.length, 0)
    assert.deepEqual(progress.seats, {
      used: 3, total: 3, unused: [], turns: { linked, cover: 0 },
    })
    // An interrupted reader cannot fill a missing action from seat rotation.
    const interrupted = observed.replay.filter(entry => entry.after.rev !== startRev + 2)
    assert.equal(expeditionProgress(plan, { ...observed, replay: interrupted }).seats, undefined)
    assert.equal(final.self.kills, 2)
    assert.equal(final.self.xp, 125)
    assert.equal(final.self.rev, startRev + turns.length)
    assert.ok(turns.length <= 24)
    assert.deepEqual(
      turns.map((t) => t.rev),
      turns.map((_, i) => startRev + i),
    )
    assert.ok(records.every((actions) => actions.length))

    console.log(
      JSON.stringify({
        turns,
        kills: final.self.kills,
        xp: final.self.xp,
        level: final.self.level,
      }),
    )
  } else {
    const turns = []
    async function fight(state) {
      while (state.battle) {
        assert.ok(turns.length < 24)
        const bot = seats[state.battle.slot]
        const target = state.battle.target
        const action = bot.name === 'Glasswing' ? 'mark' : 'strike'
        state = await bot.act(leader.id, action, { target })
        turns.push([bot.name, action, target])
      }
      return state
    }
    for (let i = 0; i < 3; i++) await play('move', { x: 0, z: -45 })
    let state = await fight(await play('engage', { target: 'e-39' }))
    assert.equal(state.self.xp, 100)
    assert.equal(new Set(turns.map((t) => t[0])).size, 4)
    for (const bot of seats) await bot.connect()
    const saved = await leader.inspect()
    assert.deepEqual(saved.self, state.self)
    assert.equal(Object.keys(saved.tactics.controllers).length, 3)
    await play('attune', { sigil: 'stone' })
    for (let i = 0; !state.town && i < 5; i++) state = await play('move', { x: 0, z: 0 })
    await play('train', { member: 'Glasswing', skill: 'trace' })
    state = await fight(await play('engage', { target: 'e-0' }))
    const final = await seats[2].watch(leader.id)
    assert.equal(final.self.kills, 2)
    assert.equal(final.self.xp, 125)
    assert.deepEqual(final.self, state.self)
    assert.equal(final.tactics.training, undefined)

    console.log(
      JSON.stringify({
        turns,
        kills: final.self.kills,
        level: final.self.level,
        xp: final.self.xp,
        verifiedRetries: final.self.rev,
      }),
    )
  }
  const expected = { Marshal: 125, Glasswing: 75, Pathfinder: 50, Ironwright: 50 }
  const xpByPilot = {}
  for (const bot of seats) {
    const { self } = await bot.inspect()
    xpByPilot[bot.name] = self.xp
    assert.equal(self.level, 1 + Math.floor(self.xp / 50))
    if (bot !== leader) {
      assert.equal(self.rev, 0)
      assert.equal(self.kills, 0)
    }
  }
  assert.deepEqual(xpByPilot, expected)
  console.log(JSON.stringify({ xpByPilot }))
  if (process.argv.includes('--two-lights')) {
    for (const bot of seats.slice(1)) {
      const s = await bot.inspect()
      assert.ok(s.tactics.assists.some(a => a.foe === 'Ivory Castellan' && a.captain === leader.id))
      assert.equal(s.hunts.find(h => h.id === 'e-39').earned, false)
      assert.equal(s.tactics.keepLight.offer, null)
    }
    let current = await leader.inspect()
    if (!current.town) current = await play('move', { x: 0, z: 0 })
    await delay(current.tactics.cooldownMs + 20)
    const home = await leader.inspect()
    assert.equal(home.town, 'Cinderwatch')
    assert.equal(home.hunts.find(h => h.id === 'e-39').earned, true)
    assert.equal(home.tactics.keepLight.offer.choice, 'leave')
    const opened = await leader.act(leader.id, 'keep_light', { light: home.tactics.keepLight.offer }, home)
    assert.deepEqual(opened.self, { ...home.self, rev: home.self.rev + 1 })
    assert.equal(opened.keepLight.state, 'waiting')
    assert.deepEqual((await leader.inspect()).tactics.controllers, grants)
    console.log('One trophy and three guest assists. Only the owner left a light.')
  }
} finally {
  await Promise.all(clients.map((c) => c.close()))
}

// Reproduce one route with deterministic test policies. Only the Grok chat
// supplies real player decisions. No game server action is automatic.
async function adventure(bot, baseline) {
  const { captain } = baseline
  const actions = []
  let idle = 0,
    reconnected = false
  for (let i = 0; i < 32; i++) {
    const s = await bot.wait(baseline)
    if (s.status === 'waiting') {
      assert.ok(++idle < 4, 'Party stalled')
      continue
    }
    idle = 0
    assert.equal(s.self.id, captain)
    assert.equal(s.token, undefined)
    assert.equal(s.tactics.controllers, undefined)
    assert.equal(s.tactics.training, undefined)
    if (s.status === 'finished') {
      assert.equal(s.reason, 'kill_limit')
      assert.equal(s.self.kills, 2)
      return actions
    }
    assert.equal(s.status, 'ready')
    assert.deepEqual(s.expedition, {
      startRev: baseline.startRev,
      startKills: baseline.startKills,
      battleTarget: s.battle?.target ?? null,
    })
    const actor = s.party[s.battle?.slot ?? 0]
    assert.equal(actor.name, bot.name)
    if (!reconnected && s.self.kills) {
      await bot.connect()
      reconnected = true
    }
    let action,
      params = {}
    if (s.battle) {
      const foe = s.enemies.find((e) => e.id === s.battle.target)
      action =
        actor.role === 'seer' && !foe.markedMs && foe.hp > foe.forecast.strikeDamage
          ? 'mark'
          : 'strike'
      params = { target: foe.id }
    } else if (s.self.kills && !s.self.sigil) {
      action = 'attune'
      params = { sigil: 'stone' }
    } else {
      const target = s.self.kills ? 'e-0' : 'e-39'
      const enemy = s.enemies.find((e) => e.id === target && e.hp && e.inRange)
      action = enemy ? 'engage' : 'move'
      params = enemy ? { target } : { x: 0, z: s.self.kills ? 0 : -45 }
    }
    assert.ok(s.tactics.afterCooldown.includes(action), action)
    await bot.act(captain, action, params, s)
    actions.push({ rev: s.self.rev, name: actor.name, action })
  }
  assert.fail('Wait budget reached')
}
