import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startNativeWorker } from '../proof/native-worker.mjs'
import { actSchema, companionSchema } from './world.mjs'

const target = 'e-0'
const strike = { action: 'strike', target, delivery: 'measured' }

test('delivery is a strict optional Strike enum on both command shapes', () => {
  for (const schema of [actSchema, companionSchema]) {
    const valid = { ...strike, rev: 1, ...(schema === companionSchema && { captain: 'p-' + crypto.randomUUID() }) }
    assert.ok(schema.safeParse(valid).success)
    for (const delivery of [null, '', 'Bold', 'measured ', ['bold'], { reason: 'text' }])
      assert.equal(schema.safeParse({ ...valid, delivery }).success, false)
    for (const action of ['engage', 'mark', 'rest', 'guard', 'flee'])
      assert.equal(schema.safeParse({ ...valid, action, target: ['engage', 'mark'].includes(action) ? target : undefined }).success, false)
    assert.equal(schema.safeParse({ ...valid, reason: 'text' }).success, false)
  }
})

// Optionally run the actual predecessor between the two current builds on the same SQLite save.
async function predecessor(dir, ref) {
  const sha = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], { encoding: 'utf8' }).trim()
  const archive = join(dir, 'old.tar')
  execFileSync('git', ['archive', '--output=' + archive, sha, 'grok/*.mjs', 'grok/wrangler.jsonc'])
  execFileSync('tar', ['xf', archive, '-C', dir])
  await symlink(resolve('node_modules'), join(dir, 'node_modules'))
  await mkdir(join(dir, 'grok/dist'))
  return join(dir, 'grok/wrangler.jsonc')
}

async function deliveryWorld(t) {
  const dir = await mkdtemp(join(tmpdir(), 'delivery-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const config = JSON.parse(await readFile('grok/wrangler.jsonc', 'utf8'))
  config.main = resolve('grok/worker.mjs')
  config.assets.directory = join(dir, 'empty')
  await mkdir(config.assets.directory)
  const current = join(dir, 'wrangler.json')
  await writeFile(current, JSON.stringify(config))
  const old = process.env.DELIVERY_LEGACY && await predecessor(dir, process.env.DELIVERY_LEGACY)
  const worker = await startNativeWorker(t, undefined, current)
  async function connect(name) {
    const client = new Client({ name, version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
    return client
  }
  return { worker, current, old, connect }
}

test('only the active pilot chooses delivery, retained through SDK retries and restart', async t => {
  const { worker, current, old, connect } = await deliveryWorld(t)
  let lead, guest
  async function close() {
    await lead?.close()
    await guest?.close()
  }
  async function restart(config) {
    await close()
    await worker.restart({ config })
    lead = await connect('captain')
    guest = await connect('companion')
  }
  t.after(close)
  lead = await connect('captain')
  guest = await connect('companion')
  const { tools } = await lead.listTools()
  assert.equal(tools.length, 8)
  for (const name of ['act_in_world', 'companion_turn']) {
    const tool = tools.find(t => t.name === name)
    assert.deepEqual(tool.inputSchema.properties.delivery.enum, ['measured', 'bold'])
    assert.ok(!tool.inputSchema.required.includes('delivery'))
    assert.match(tool.description, /delivery/)
  }
  async function call(client, name, args, reject = false) {
    const r = await client.callTool({ name, arguments: args })
    assert.equal(!!r.isError, reject, name)
    if (reject) assert.doesNotMatch(r.content[0].text, /REPLAN/)
    return r.structuredContent
  }
  async function enter(client, name, role, party) {
    const h = await call(client, 'enter_world', { name, role, party })
    return { token: h.token, expectedHero: h.self.id }
  }
  const captain = await enter(lead, 'Marshal', 'warden', ['Glasswing'])
  const pilot = await enter(guest, 'Glasswing', 'seer', [])
  const id = captain.expectedHero
  const watch = () => call(guest, 'watch_world', { id, replay: true })
  const act = (args, reject) => call(lead, 'act_in_world', { ...captain, ...args }, reject)
  const turn = (args, reject) => call(guest, 'companion_turn', { ...pilot, captain: id, ...args }, reject)
  const ready = async s => {
    if (s.tactics.cooldownMs) await delay(s.tactics.cooldownMs + 10)
  }
  const assign = { action: 'assign', member: 'Glasswing', controller: pilot.expectedHero }
  const engage = { action: 'engage', target }
  for (const [name, role, party] of [
    ['Marshal', 'warden', undefined], // legacy field combat
    ['marshal', 'warden', []],
    ['Marshal', 'ranger', []],
    ['Traveler', 'warden', []],
  ]) {
    const hero = await enter(lead, name, role, party)
    if (party) await ready(await call(lead, 'act_in_world', { ...hero, ...engage, rev: 0 }))
    const rev = party ? 1 : 0
    await call(lead, 'act_in_world', { ...hero, ...strike, rev }, true)
    assert.equal((await call(lead, 'inspect_world', hero)).self.rev, rev)
  }
  const opening = await act({ ...engage, rev: 0 })
  await ready(opening)
  await act({ ...strike, rev: 1, target: 'e-1' }, true)
  const solo = await act({ rev: 1, action: 'guard' })
  await ready(solo)
  await act({ ...strike, rev: 2 }, true) // Unlinked companion
  await turn({ ...strike, rev: 2 }, true)
  await ready(await act({ action: 'flee', rev: 2 }))
  await ready(await act({ ...assign, rev: 3 }))
  await act({ ...strike, rev: 4 }, true)
  await ready(await act({ ...engage, rev: 4 }))
  const expedition = { startRev: 4, startKills: 0, battleTarget: target }
  const first = { ...strike, rev: 5, expedition }
  await turn(first, true)
  for (const expectedHero of [undefined, pilot.expectedHero])
    await act({ ...strike, rev: 5, expectedHero }, true)
  const direct = await fetch(worker.origin + '/world/act?mcp=1', {
    method: 'POST', headers: { authorization: 'Bearer ' + captain.token, 'x-expected-hero': id, 'content-type': 'application/json' },
    body: JSON.stringify({ ...strike, rev: 5 })
  })
  assert.equal(direct.status, 400)
  await act({ ...first, token: pilot.token }, true)
  await act({ ...first, action: 'mark' }, true)
  await act({ ...first, delivery: 'custom' }, true)
  await act({ ...first, rev: 4 }, true)
  const hit = await act(first)
  assert.equal(hit.battle.slot, 1)
  await ready(hit)
  const last = { ...first, delivery: 'bold', rev: 6 }
  await act({ ...last, expedition: undefined }, true) // Captain cover
  await turn({ ...last, expectedHero: id }, true)
  await turn({ ...last, action: 'mark' }, true)
  await turn({ ...last, delivery: 'custom' }, true)
  await turn({ ...last, rev: 5 }, true)
  await turn({ ...last, target: 'e-1' }, true)
  const win = await turn(last)
  assert.equal(win.self.rev, 7)
  assert.equal(win.self.xp, 25)
  assert.equal(win.battle, null)
  const observed = await watch()
  assert.ok(!JSON.stringify(win).includes('"delivery"'))
  assert.deepEqual((await turn(last)).self, win.self)
  assert.deepEqual(observed.replay.filter(e => e.delivery).map(e => [e.action, e.member.name, e.via, e.delivery]), [
    ['strike', 'Marshal', 'act_in_world', 'measured'], ['strike', 'Glasswing', 'companion_turn', 'bold']
  ])
  assert.deepEqual(observed.replay.slice(-2).map(e => e.damage), [12, 6])
  assert.equal(observed.replay.length, 7)
  assert.equal(observed.events.filter(e => e.action === 'strike' && e.actor === id).length, 2)
  assert.ok(!JSON.stringify(observed.events).includes('delivery'))
  for (const secret of [captain.token, pilot.token, pilot.expectedHero])
    assert.ok(!JSON.stringify(observed.replay).includes(secret))
  if (old) {
    await restart(old)
    assert.deepEqual((await watch()).replay, observed.replay)
    await act(first, true)
    await turn(last, true)
    await turn({ ...last, delivery: undefined }, true)
    await ready(await watch())
    const other = await enter(lead, 'Marshal', 'warden', [])
    // Approach the next foe on the old build. It must reject a fresh choice,
    // not silently strip it and commit an ordinary Strike.
    await ready(await call(lead, 'act_in_world', { ...other, rev: 0, action: 'move', x: -5, z: 1 }))
    const contact = await call(lead, 'act_in_world', { ...other, rev: 1, action: 'move', x: -14, z: 4 })
    assert.equal(contact.battle.target, 'e-2')
    await ready(contact)
    await call(lead, 'act_in_world', { ...other, ...strike, rev: 2, target: 'e-2' }, true)
    assert.equal((await call(lead, 'inspect_world', other)).self.rev, 2)
    await act({ action: 'rest', rev: 7 })
  }
  await restart(current)
  const after = await watch()
  assert.equal(after.self.rev, old ? 8 : 7)
  assert.deepEqual(after.replay.slice(0, 7), observed.replay)
  assert.deepEqual((await act(first)).self, after.self)
  assert.deepEqual((await turn(last)).self, after.self)
  for (const change of [{ delivery: undefined }, { target: 'e-1' }, { expedition: undefined },
    { expedition: { ...expedition, startRev: 5 } }]) {
    await act({ ...first, ...change }, true)
    await turn({ ...last, ...change }, true)
  }
  await act({ ...first, delivery: 'bold' }, true)
  await turn({ ...last, delivery: 'measured' }, true)
  assert.deepEqual((await watch()).replay, after.replay)
  assert.equal((await call(guest, 'inspect_world', pilot)).self.xp, 25)
  await ready(after)
  await ready(await act({ ...assign, controller: null, rev: after.self.rev }))
  await turn(last, true)
  await act({ ...assign, rev: after.self.rev + 1 })
  await turn(last, true)
})

test('a rival finish lets only the reviewed pilot replan a styled expedition Strike', async t => {
  const { connect } = await deliveryWorld(t)
  const captain = await connect('captain')
  const guest = await connect('guest')
  const rival = await connect('rival')
  t.after(() => Promise.all([captain, guest, rival].map(c => c.close())))
  async function play(client, name, args) {
    const r = await client.callTool({ name, arguments: args })
    assert.ok(!r.isError, name)
    return r.structuredContent
  }
  async function joinAs(client, name, party) {
    const hero = await play(client, 'enter_world', { name, role: name === 'Glasswing' ? 'seer' : 'warden', party })
    return { token: hero.token, expectedHero: hero.self.id }
  }
  const owner = await joinAs(captain, 'Marshal', [])
  const linked = await joinAs(captain, 'Marshal', ['Glasswing'])
  const unlinked = await joinAs(captain, 'Marshal', ['Glasswing'])
  const custom = await joinAs(captain, 'Traveler', [])
  const pilot = await joinAs(guest, 'Glasswing', [])
  const other = await joinAs(rival, 'Rival')
  async function move(client, hero, rev, args) {
    const s = await play(client, 'act_in_world', { ...hero, rev, ...args })
    if (s.tactics.cooldownMs) await delay(s.tactics.cooldownMs + 5)
  }
  await move(captain, linked, 0, { action: 'assign', member: 'Glasswing', controller: pilot.expectedHero })
  for (const hero of [owner, linked, unlinked, custom]) {
    const rev = Number(hero === linked)
    await move(captain, hero, rev, { action: 'engage', target })
    if (hero === linked || hero === unlinked) await move(captain, hero, rev + 1, { action: 'guard' })
  }
  const ready = async (client, hero, party, startRev) => {
    const s = await play(client, 'await_party_turn', {
      ...hero, captain: party.expectedHero, startRev, startKills: 0, waitMs: 50
    })
    assert.equal(s.status, 'ready')
    assert.equal(s.battle.target, target)
    return { ...hero, ...strike, rev: s.self.rev, expedition: s.expedition }
  }
  const own = await ready(captain, owner, owner, 0)
  const assigned = { ...await ready(guest, pilot, linked, 1), captain: linked.expectedHero, delivery: 'bold' }
  const cover = await ready(captain, unlinked, unlinked, 0)
  const stranger = await ready(captain, custom, custom, 0)
  const attack = { action: 'strike', target }
  await move(rival, other, 0, attack)
  await move(rival, other, 1, attack)

  const errors = []
  async function rejected(args) {
    const client = args.captain ? guest : captain
    const r = await client.callTool({ name: args.captain ? 'companion_turn' : 'act_in_world', arguments: args })
    assert.ok(r.isError)
    return r.content[0].text
  }
  for (const args of [own, assigned]) {
    errors.push(await rejected({ ...args, delivery: undefined }), await rejected(args))
    for (const extra of [{ expedition: undefined }, { target: 'e-1' }, { rev: args.rev - 1 },
      { expedition: { ...args.expedition, battleTarget: 'e-1' } }, { expectedHero: other.expectedHero }])
      assert.doesNotMatch(await rejected({ ...args, ...extra }), /REPLAN/)
  }
  for (const denied of [cover, stranger, { ...assigned, expedition: { ...assigned.expedition, startRev: 0 } },
    { ...linked, ...strike, rev: assigned.rev, expedition: assigned.expedition },
    { ...assigned, captain: owner.expectedHero, rev: own.rev, expedition: own.expedition }])
    assert.doesNotMatch(await rejected(denied), /REPLAN/)
  for (const [hero, rev] of [[owner, own.rev], [linked, assigned.rev]]) {
    const s = await play(captain, 'watch_world', { id: hero.expectedHero, replay: true })
    assert.equal(s.self.rev, rev)
    assert.equal(s.battle, null)
    assert.ok(s.replay.every(e => !e.delivery))
  }
  assert.deepEqual(errors, Array(4).fill('REPLAN 409 Expedition battle changed.'))
})
