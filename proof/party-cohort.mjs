// npm run build:grok && node proof/party-cohort.mjs
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { unstable_dev } from 'wrangler'
import { expeditionPlan } from '../grok/expedition.mjs'

const directory = await mkdtemp(join(tmpdir(), 'party-cohort-'))
const clients = new Set()
const timings = new Map()
let worker
async function boot() {
  worker = await unstable_dev('grok/worker.mjs', {
    config: 'grok/wrangler.jsonc', local: true, ip: '127.0.0.1', persistTo: directory,
    logLevel: 'error', experimental: { disableExperimentalWarning: true, disableDevRegistry: true, watch: false }
  })
}
async function stop() {
  await Promise.all([...clients].map(c => c.close()))
  clients.clear()
  await worker?.stop()
  worker = undefined
}

async function connect(name, role, party, saved) {
  const client = new Client({ name: 'local-cohort', version: '1' })
  clients.add(client)
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + worker.port + '/mcp?world=v1')))
  async function call(tool, args, reject = false) {
    const before = performance.now()
    const reply = await client.callTool({ name: tool, arguments: args })
    if (!timings.has(tool)) timings.set(tool, [])
    timings.get(tool).push(performance.now() - before)
    if (reject) {
      assert.ok(reply.isError && reply.content[0].text.includes(reject), tool)
      return
    }
    if (reply.isError && args.expedition && ['act_in_world', 'companion_turn'].includes(tool) &&
        reply.content[0].text.startsWith('REPLAN ')) return { replan: reply.content[0].text }
    assert.ok(!reply.isError, tool)
    return reply.structuredContent
  }
  const joined = saved ?? await call('enter_world', { name, role, party })
  const auth = { token: joined.token, expectedHero: joined.self.id }
  const inspect = async () => {
    const state = await call('inspect_world', auth)
    assert.equal(state.self.id, auth.expectedHero)
    assert.equal(state.self.name, name)
    assert.equal(state.self.role, role)
    return state
  }
  const state = await inspect()
  assert.deepEqual(state.self, joined.self)
  return {
    id: state.self.id, inspect,
    resume: self => connect(name, role, party, { self, token: auth.token }),
    mismatch: id => call('inspect_world', { ...auth, expectedHero: id }, '409'),
    foreignWait: captain => call('await_party_turn', {
      ...auth, captain, startRev: 1, startKills: 0, waitMs: 1
    }, '403'),
    wait: baseline => call('await_party_turn', { ...auth, ...baseline, waitMs: 5000 }),
    play: (args, guest = false) => call(guest ? 'companion_turn' : 'act_in_world', { ...auth, ...args }),
    watch: id => call('watch_world', { id, replay: true })
  }
}

// Each captain prefers a different route, using only visible enemies.
function command(state, [x,z]) {
  if (state.battle) return { action: 'strike', target: state.battle.target }
  if (state.self.hp < 65) return { action: 'rest' }
  const score = foe => Math.hypot(foe.x - x, foe.z - z)
  const foe = state.enemies.find(e => e.hp && score(e) < 5)
  if (!foe) return { action: 'move', x, z }
  return foe.inRange ? { action: 'engage', target: foe.id } : { action: 'move', x: foe.x, z: foe.z }
}

async function adventure(bot, baseline, route) {
  const guest = bot.id !== baseline.captain
  const moves = []
  let waiting = 0, replans = 0
  for (let i = 0; i < 32; i++) {
    const state = await bot.wait(baseline)
    if (state.status === 'waiting') {
      assert.ok(++waiting < 4)
      continue
    }
    waiting = 0
    assert.equal(state.self.id, baseline.captain)
    assert.equal(state.tactics.controllers, undefined)
    if (state.status === 'finished') {
      assert.equal(state.reason, 'kill_limit')
      return moves
    }
    assert.equal(state.status, 'ready')
    assert.equal(Boolean(state.party[state.battle?.slot ?? 0].controlled), guest)
    await delay(state.tactics.cooldownMs + 20)
    const { rev } = state.self
    const args = { ...command(state, route[state.self.kills]), rev, expedition: state.expedition }
    if (guest) args.captain = baseline.captain
    const result = await bot.play(args, guest)
    if (result.replan) {
      assert.ok(++replans <= 2, 'Replan limit reached')
      console.log({ guest, rev, action: args.action, reason: result.replan })
      continue // Count this wait. Discard the action and keep the original baseline.
    }
    assert.equal(result.self.rev, rev + 1)
    assert.equal(result.self.id, baseline.captain)
    moves.push(rev)
  }
  assert.fail('Wait limit reached')
}

async function run({ leader, guest, route }, round) {
  const start = await leader.inspect()
  assert.equal(start.tactics.controllers.Glasswing, guest.id)
  const { captain, startRev, startKills } = expeditionPlan(start)
  const baseline = { captain, startRev, startKills }
  const [own, linked] = await Promise.all([leader, guest].map(bot => adventure(bot, baseline, route)))
  const [end, personal, observed] = await Promise.all([leader.inspect(), guest.inspect(), guest.watch(captain)])
  assert.deepEqual(observed.self, end.self)
  assert.equal(observed.tactics.controllers, undefined)
  assert.equal(observed.tactics.assists, undefined)
  assert.equal(end.self.kills, startKills + 2)
  assert.deepEqual([...own,...linked].sort((a,b) => a-b),
    Array.from({ length: end.self.rev - startRev }, (_, i) => startRev + i))
  assert.ok(linked.length)
  assert.equal(personal.self.rev, 0)
  assert.equal(personal.self.kills, 0)
  const awards = personal.tactics.assists ?? []
  assert.equal(awards.length, round * 2)
  assert.equal(personal.self.xp, end.self.xp)
  assert.equal(personal.self.level, 1 + Math.floor(personal.self.xp / 50))
  const turns = observed.replay.filter(e => e.before.rev >= startRev)
  assert.equal(turns.length, own.length + linked.length)
  const wins = turns.filter(e => e.after.kills > e.before.kills)
  assert.equal(wins.length, 2)
  const earned = wins.reduce((sum, e) => sum + 25 * e.foe.level, 0)
  assert.equal(end.self.xp - start.self.xp, earned)
  assert.equal(awards.reduce((sum,a) => sum + a.earned, 0), personal.self.xp)
  const current = awards.slice(0, 2)
  const publicGuest = await leader.watch(guest.id)
  assert.equal(publicGuest.self.id, guest.id)
  assert.equal(publicGuest.self.xp, personal.self.xp)
  assert.equal(publicGuest.tactics.assists, undefined)
  assert.equal(publicGuest.tactics.controllers, undefined)
  assert.deepEqual(current.map(a => a.total), [personal.self.xp, personal.self.xp - current[0].earned])
  assert.equal(new Set(current.map(a => a.rev)).size, 2)
  assert.deepEqual(current.map(a => a.foe), wins.map(t => t.foe.name).reverse())
  for (const award of current) {
    assert.ok(Number.isSafeInteger(award.rev) && award.rev >= startRev && award.rev < end.self.rev)
    assert.equal(award.captain, captain)
    assert.ok(linked.includes(award.rev))
    const turn = turns.find(e => e.before.rev === award.rev)
    assert.equal(turn.foe.name, award.foe)
    assert.equal(turn.action, award.action)
    assert.equal(award.earned, 25 * turn.foe.level)
  }
  console.log({ round, route, paid: current.map(({ foe, action, earned }) => ({ foe, action, earned })), moves: own.length + linked.length, linked: linked.length,
    kills: end.self.kills, xp: end.self.xp, guestXp: personal.self.xp, nearby: end.players.length })
  return { leader: end.self, guest: personal.self, awards }
}

try {
  await boot()
  const parties = await Promise.all([
    [[16,16],[16,48],[48,48],[48,16]],
    [[-16,-16],[-16,-48],[-48,-48],[-48,-16]],
    [[6,-5],[15,-14],[16,-48],[48,-16]]
  ].map(async route => {
    const leader = await connect('Marshal','warden',['Glasswing'])
    const guest = await connect('Glasswing','seer',[])
    await leader.play({ action: 'assign', member: 'Glasswing', controller: guest.id, rev: 0 })
    return { leader, guest, route }
  }))
  const ids = new Set(parties.flatMap(({leader,guest}) => [leader.id, guest.id]))
  assert.equal(ids.size, 6)
  await parties[0].guest.foreignWait(parties[1].leader.id)
  for (const { leader, guest } of parties) {
    const start = await leader.inspect()
    assert.deepEqual(new Set(start.players.map(p => p.id)), ids.difference(new Set([leader.id])))
    await guest.mismatch(leader.id)
  }
  console.log('All captains saw five other heroes. Cross-save and foreign-party checks passed.')
  const saved = await Promise.all(parties.map(p => run(p, 1)))
  await stop()
  await boot()
  for (const [i, party] of parties.entries()) {
    party.leader = await party.leader.resume(saved[i].leader)
    party.guest = await party.guest.resume(saved[i].guest)
    assert.deepEqual((await party.guest.inspect()).tactics.assists, saved[i].awards)
  }
  console.log('Cold restart restored all six heroes and their assist histories.')
  await Promise.all(parties.map(p => run(p, 2)))
  for (const [tool, samples] of timings) {
    samples.sort((a,b) => a-b)
    console.log(tool, samples.length, 'p95 ms', Math.round(samples[Math.ceil(samples.length * .95)-1]))
  }
} finally {
  await stop()
  await rm(directory, { recursive: true, force: true })
}
