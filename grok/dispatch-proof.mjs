// Run against a fresh local Worker. Separate SDK clients stand in for private
// Bot conversations. Each guest receives only the captain's public hero ID.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { pilots } from './pilots.mjs'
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
  async function act(captain, action, extra) {
    const owner = captain === id
    const state = owner ? await inspect() : await watch(captain)
    if (!owner) {
      assert.equal(state.party[state.battle.slot].name, name)
      assert.ok(turnOrder(state).includes(name))
      assert.equal(state.tactics.controllers, undefined)
    }
    await delay(state.tactics.cooldownMs + 20)
    const args = { ...auth, action, rev: state.self.rev, ...extra }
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
  return { name, id, connect, inspect, watch, act }
}

try {
  const group = [pilots[4], pilots[2], pilots[1]]
  const leader = await create(
    pilots[0],
    group.map((p) => p.name),
  )
  const seats = [leader]
  const play = (action, extra) => leader.act(leader.id, action, extra)
  for (const p of group) {
    const guest = await create(p)
    await play('assign', { member: p.name, controller: guest.id })
    seats.push(guest)
  }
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
  for (const bot of seats.slice(1)) {
    const { self } = await bot.inspect()
    assert.equal(self.xp, 0)
    assert.equal(self.rev, 0)
  }
  console.log(
    JSON.stringify({
      turns,
      kills: final.self.kills,
      level: final.self.level,
      xp: final.self.xp,
      verifiedRetries: final.self.rev,
    }),
  )
} finally {
  await Promise.all(clients.map((c) => c.close()))
}
