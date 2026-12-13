import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { hunts, landmarks } from './regions.mjs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startNativeWorker } from '../proof/native-worker.mjs'

async function waitForCooldown({ tactics: { cooldownMs } }) {
  assert.ok(Number.isSafeInteger(cooldownMs) && cooldownMs >= 0)
  if (cooldownMs > 0) await delay(cooldownMs + 5)
}

async function testWorld(t) {
  const dir = await mkdtemp(join(tmpdir(), 'frontier-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const config = JSON.parse(await readFile('grok/wrangler.jsonc', 'utf8'))
  config.main = resolve('grok/worker.mjs')
  config.assets.directory = dir
  const path = join(dir, 'wrangler.json')
  await writeFile(path, JSON.stringify(config))
  const worker = await startNativeWorker(t, config.main, path)
  return worker
}

test('MCP heroes and browser spectators share durable PvE state across a runtime restart', async (t) => {
  const worker = await testWorld(t)
  function post(op, body, token, extra = {}) {
    return fetch(worker.origin + '/world/' + op, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: 'Bearer ' + token }),
        ...extra
      },
      body: JSON.stringify(body)
    })
  }
  const client = new Client({ name: 'local-world-proof', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  t.after(() => client.close())
  const call = (name, args) => client.callTool({ name, arguments: args })
  const entry = await call('enter_world', { name: 'Echo', role: 'warden' })
  assert.ok(!entry.isError, JSON.stringify(entry.content))
  const { self, token } = entry.structuredContent
  assert.equal(self.rev, 0)
  assert.equal(self.sigil, null)
  assert.deepEqual(entry.structuredContent.tactics.sigils, [])
  assert.deepEqual(entry.structuredContent.enemies.find((e) => e.id === 'e-0').forecast, {
    strikeDamage: 12,
    markDamage: 3,
    incomingDamage: 4,
    guardedDamage: 1,
    charged: false,
    moveName: 'Spectral Cut'
  })
  assert.match(token, /^[a-f0-9]{64}$/)
  assert.ok(!JSON.stringify(entry.content).includes(token))
  assert.ok(entry.content[0].text.includes('?watch=' + self.id))
  const joined = await post('join', { name: 'Echo', role: 'ranger' })
  assert.equal(joined.status, 201)
  const ally = await joined.json()
  assert.notEqual(ally.token, token)
  assert.equal(ally.players[0].id, self.id)
  assert.equal((await post('look', {}, self.id)).status, 401)
  assert.equal((await post('act', { action: 'move', x: 101, z: 0, rev: 0 }, token)).status, 400)
  assert.equal(
    (await post('watch', { id: self.id }, null, { origin: 'https://outside.example' })).status,
    403
  )
  const mark = { action: 'mark', target: 'e-0', rev: 0 }
  const marked = await call('act_in_world', { ...mark, token })
  assert.equal(marked.structuredContent.self.rev, 1)
  assert.equal(marked.structuredContent.self.hp, self.hp - 4)
  assert.equal(marked.structuredContent.enemies.find((e) => e.id === 'e-0').hp, 15)
  // The shape of a reply is not part of a command's retry identity.
  const compact = await call('act_in_world', { ...mark, token, brief: true })
  assert.ok(!compact.isError, JSON.stringify(compact.content))
  const brief = compact.structuredContent
  assert.deepEqual(brief.self, marked.structuredContent.self)
  assert.equal(brief.nearbyPlayers, 1)
  assert.ok(!('players' in brief || 'events' in brief || 'hunts' in brief))
  assert.ok(!JSON.stringify(compact).includes(token))
  assert.ok(brief.tactics.afterCooldown.includes('strike'))
  assert.deepEqual(
    brief.enemies.find((e) => e.id === 'e-0').forecast,
    marked.structuredContent.enemies.find((e) => e.id === 'e-0').forecast
  )
  assert.ok(JSON.stringify(brief).length < JSON.stringify(marked.structuredContent).length / 2)
  assert.equal((await post('act', { ...mark, brief: true }, token)).status, 400)
  const browserRetry = await (await post('act?brief=1', mark, token)).json()
  assert.equal(browserRetry.players[0].id, ally.self.id)
  assert.ok(browserRetry.events.length > 0)
  const strike = { action: 'strike', target: 'e-0', rev: 0 }
  const simultaneous = await Promise.all([
    post('act', strike, ally.token),
    post('act', strike, ally.token)
  ])
  for (const response of simultaneous) assert.equal((await response.json()).self.rev, 1)
  const finish = { action: 'strike', rev: 1, target: 'e-0' }
  await delay(350)
  // A public caller cannot choose its attribution. Cross-transport retries
  // must preserve the very first accepted route in either direction.
  assert.equal((await post('act', { ...finish, via: 'companion_turn' }, token)).status, 400)
  const won = await (await post('act?mcp=1', finish, token, { 'x-mcp': '1' })).json()
  assert.equal(won.self.kills, 1)
  assert.equal(won.self.xp, 25)
  assert.equal(won.self.level, 1)
  assert.equal(won.players[0].xp, 25)
  assert.equal(won.enemies.find((e) => e.id === 'e-0').hp, 0)
  const kill = (await call('act_in_world', { ...finish, token, brief: true })).structuredContent
  assert.deepEqual(kill.self, won.self)
  assert.equal(kill.enemies.find((e) => e.id === 'e-0').hp, 0)
  assert.ok(!kill.tactics.afterCooldown.includes('strike'))
  assert.ok(kill.enemies.some((e) => e.id === 'e-2' && e.hp > 0))
  const watcher = (await client.listTools()).tools.find((t) => t.name === 'watch_world')
  assert.deepEqual(watcher._meta.ui.visibility, ['model', 'app'])
  assert.equal(watcher.annotations.readOnlyHint, true)
  assert.equal(watcher.inputSchema.properties.replay?.type, 'boolean')
  const watch = await call('watch_world', { id: self.id })
  const withReplay = (await call('watch_world', { id: self.id, replay: true })).structuredContent
  assert.deepEqual(
    Object.keys(withReplay).sort(),
    [...Object.keys(watch.structuredContent), 'replay'].sort()
  )
  const browserTrail = async (id) =>
    (await (await post('watch', { id, replay: true })).json()).replay
  assert.deepEqual(await browserTrail(self.id), withReplay.replay)
  const [opening, finisher] = withReplay.replay
  assert.deepEqual(
    withReplay.replay.map((r) => r.action),
    ['mark', 'strike']
  )
  assert.deepEqual([opening.via, finisher.via], ['act_in_world', '/world/act'])
  assert.deepEqual(opening.after, finisher.before)
  assert.deepEqual([opening.foe.hp, opening.damage, opening.counter], [18, 3, 4])
  assert.deepEqual([finisher.foe.hp, finisher.damage, finisher.counter], [2, 2, 0])
  assert.deepEqual([finisher.after.xp, finisher.after.kills, finisher.after.rev], [25, 1, 2])
  const [assist] = await browserTrail(ally.self.id)
  assert.equal(assist.after.xp, 0)
  assert.equal(assist.after.kills, 0)
  for (const value of [
    entry.structuredContent,
    marked.structuredContent,
    brief,
    await (await post('watch', { id: self.id, replay: false })).json(),
    watch.structuredContent
  ]) {
    assert.ok(!('replay' in value))
  }
  assert.equal((await post('watch', { id: self.id, replay: 'true' })).status, 400)
  assert.equal(watch.structuredContent.self.rev, 2)
  assert.ok(!JSON.stringify(watch).includes(token))
  assert.equal((await call('view_world', { token })).structuredContent.self.id, self.id)
  const ids = new Set([self.id, ally.self.id, ...won.enemies.map((e) => e.id)])
  assert.ok(won.events.length > 0 && won.events.every((e) => ids.has(e.actor) && ids.has(e.target)))
  // Reconstruct a pre-hunt SQLite save from this live session. Only the additive
  // hunt state is removed; credentials, damaged enemies and command receipts persist.
  await worker.stop()
  const files = await readdir(worker.stateDirectory, { recursive: true })
  const save = files.find((f) => f.endsWith('.sqlite') && f.includes('WorldRoom'))
  assert.ok(save)
  const db = new DatabaseSync(join(worker.stateDirectory, save))
  try {
    db.exec(
      'DROP TABLE IF EXISTS hero_replay; DROP TABLE IF EXISTS parties; ALTER TABLE enemies DROP COLUMN life; ALTER TABLE players DROP COLUMN sigil; DROP TABLE IF EXISTS elite_counters; DROP TABLE IF EXISTS trophies; DELETE FROM enemies WHERE CAST(substr(id,3) AS INTEGER)>=39'
    )
    assert.equal(db.prepare('SELECT count(*) AS n FROM enemies').get().n, 39)
  } finally {
    db.close()
  }
  await worker.restart()
  const replay = await (await post('act', finish, token)).json()
  assert.deepEqual(replay.self, won.self)
  assert.deepEqual(await browserTrail(self.id), [])
  assert.equal((await post('act', { ...finish, target: 'e-1' }, token)).status, 409)
  const spectated = await (await post('watch', { id: ally.self.id })).json()
  assert.equal(spectated.self.xp, 25)
  assert.ok(!('token' in spectated))
  await delay(350)
  const moved = await (await post('act', { action: 'move', x: 100, z: 0, rev: 2 }, token)).json()
  assert.equal(moved.self.x, 12)
  assert.deepEqual(
    moved.hunts,
    hunts.map((h) => ({
      ...h, hp: 40 * h.level, maxHp: 40 * h.level, respawnMs: 0,
      contributors: 0, creditMs: 0, charged: false, earned: false
    }))
  )
  assert.deepEqual(
    hunts.map((h) => [h.region, h.x, h.z]),
    landmarks.slice(1)
  )
  assert.equal(moved.tactics.reach, 10)
  assert.equal(moved.tactics.xpToLevel, 25)
  assert.equal(moved.enemies.find((e) => e.id === 'e-0').hp, 0)

  const sdk = new Client({ name: 'hunt-upgrade-proof', version: '1' })
  await sdk.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  t.after(() => sdk.close())
  const look = async (token) =>
    (await sdk.callTool({ name: 'inspect_world', arguments: { token } })).structuredContent
  async function act(token, state, action, params = {}) {
    await waitForCooldown(state)
    const result = await sdk.callTool({
      name: 'act_in_world',
      arguments: { token, rev: state.self.rev, action, ...params }
    })
    assert.ok(!result.isError, JSON.stringify(result.content))
    return result.structuredContent
  }
  const hunt = moved.hunts[0]
  const target = { target: hunt.id }
  async function approach(token) {
    let state = await look(token)
    // Stay in reach for the guardian's full one-unit orbit while the ally acts.
    const withinReach = () =>
      Math.hypot(state.self.x - hunt.x, state.self.z - hunt.z) + 1 <= state.tactics.reach
    for (let i = 0; i < 8 && !withinReach(); i++)
      state = await act(token, state, 'move', { x: hunt.x, z: hunt.z })
    assert.ok(state.enemies.some((e) => e.id === hunt.id && e.inRange))
    return state
  }
  let [hero, partner] = await Promise.all([approach(token), approach(ally.token)])
  partner = await act(ally.token, partner, 'guard')
  assert.equal(partner.tactics.guarding, true)
  partner = await act(ally.token, partner, 'mark', target)
  assert.equal(partner.tactics.guarding, false)
  assert.equal(partner.enemies.find((e) => e.id === hunt.id).markedMs, 8000)
  const scout = await (await post('join', { name: 'Scout', role: 'seer' })).json()
  const away = await act(scout.token, scout, 'move', { x: 0, z: 12, brief: true })
  assert.ok(!away.enemies.some((e) => e.id === hunt.id))
  assert.deepEqual(away.rallies, [{
    id: hunt.id, x: hunt.x, z: hunt.z, hp: hunt.maxHp - 3,
    contributors: 1, creditMs: 0, charged: false
  }])
  const remote = await look(scout.token)
  assert.ok(!remote.enemies.some((e) => e.id === hunt.id))
  assert.deepEqual(remote.hunts[0], { ...hunt, hp: hunt.maxHp - 3, contributors: 1 })
  assert.ok(partner.hunts[0].creditMs > 0)
  const rested = await act(ally.token, partner, 'rest')
  assert.equal(rested.self.hp, rested.self.maxHp)
  // The action and its snapshot share a server timestamp. Only a living target
  // can prove expiry between requests, since a kill also clears Mark.
  function forecastAt(before, after) {
    const expired = before.markedMs > 0 && after.markedMs === 0 && after.respawnMs === 0
    if (!expired) return before.forecast
    const { unmarkedStrikeDamage, unmarkedMarkDamage, ...rest } = before.forecast
    return { ...rest, strikeDamage: unmarkedStrikeDamage, markDamage: unmarkedMarkDamage }
  }
  // Decide from the same public forecast a Grok client receives.
  hero = await look(token)
  const sdkFoe = hero.enemies.find((e) => e.id === hunt.id)
  const browserLook = await (await post('look', {}, token)).json()
  const browserFoe = browserLook.enemies.find((e) => e.id === hunt.id)
  assert.deepEqual(browserFoe.forecast, forecastAt(sdkFoe, browserFoe))
  let lastRev
  let guardedHeavy = false
  for (let n = 0; n < 16 && !hero.hunts[0].earned; n++) {
    const foe = hero.enemies.find((e) => e.id === hunt.id)
    const f = foe.forecast
    assert.ok(f)
    if (f.charged && f.strikeDamage < foe.hp && !hero.tactics.guarding) {
      hero = await act(token, hero, 'guard')
      continue
    }
    const before = hero.self.hp
    const guard = hero.tactics.guarding
    lastRev = hero.self.rev
    hero = await act(token, hero, 'strike', target)
    const remaining = hero.enemies.find((e) => e.id === hunt.id)
    assert.equal(remaining.hp, foe.hp - forecastAt(foe, remaining).strikeDamage)
    assert.equal(
      before - hero.self.hp,
      remaining.hp ? (guard ? f.guardedDamage : f.incomingDamage) : 0
    )
    if (remaining.hp && f.charged && guard) {
      guardedHeavy = true
      assert.ok(f.guardedDamage < f.incomingDamage)
    }
  }
  assert.ok(guardedHeavy)
  const reward = 25 * hunt.level + hunt.bonusXp
  assert.equal(hero.self.xp, 25 + reward)
  assert.equal(hero.hunts[0].earned, true)
  assert.ok(hero.enemies.find((e) => e.id === hunt.id).respawnMs > 0)
  assert.ok(hero.self.hp < hero.self.maxHp)
  assert.deepEqual(hero.tactics.sigils, ['ember', 'stone', 'bloom'])
  assert.ok(!hero.tactics.legalActions.includes('attune'))
  const attuneRev = hero.self.rev
  hero = await act(token, hero, 'attune', { sigil: 'ember' })
  assert.equal(hero.self.sigil, 'ember')
  assert.deepEqual(hero.tactics.sigils, [])
  const attuned = (
    await sdk.callTool({
      name: 'act_in_world',
      arguments: { token, rev: attuneRev, action: 'attune', sigil: 'ember', brief: true }
    })
  ).structuredContent
  assert.deepEqual(attuned.self, hero.self)
  assert.deepEqual(attuned.trophies, [hunt.id])
  assert.deepEqual(attuned.rallies, [])
  assert.deepEqual(attuned.tactics.sigils, [])
  assert.ok(!attuned.tactics.afterCooldown.includes('attune'))
  const peer = await look(ally.token)
  assert.equal(peer.players.find((p) => p.id === hero.self.id).sigil, 'ember')
  for (const invalid of [
    { action: 'attune' },
    { action: 'rest', sigil: 'stone' },
    { action: 'attune', sigil: 'ember', target: hunt.id }
  ]) {
    const rejected = await sdk.callTool({
      name: 'act_in_world',
      arguments: { token, rev: hero.self.rev, ...invalid }
    })
    assert.equal(rejected.isError, true)
  }
  const trailBeforeRestart = await browserTrail(self.id)
  await worker.restart()
  const retry = await (
    await post('act', { action: 'strike', rev: lastRev, ...target }, token)
  ).json()
  const same = await (
    await post('act', { action: 'attune', sigil: 'ember', rev: attuneRev }, token)
  ).json()
  assert.deepEqual(same.self, hero.self)
  assert.equal(
    same.events.filter(
      (e) => e.action === 'attune' && e.actor === hero.self.id && e.target === e.actor
    ).length,
    1
  )
  assert.equal(
    (await post('act', { action: 'attune', sigil: 'stone', rev: attuneRev }, token)).status,
    409
  )
  assert.deepEqual(retry.self, hero.self)
  const trail = await browserTrail(self.id)
  assert.deepEqual(trail, trailBeforeRestart)
  assert.equal(trail[0].before.rev, 2)
  assert.equal(trail[0].after.x, 12)
  assert.equal(trail.at(-1).action, 'attune')
  assert.equal(trail.at(-1).before.sigil, null)
  assert.equal(trail.at(-1).after.sigil, 'ember')
  assert.deepEqual(
    [trail.at(-2).after.xp, trail.at(-2).after.level, trail.at(-2).after.kills],
    [hero.self.xp, hero.self.level, hero.self.kills]
  )
  const eliteAfterRestart = retry.enemies.find((e) => e.id === hunt.id)
  assert.equal(eliteAfterRestart.hp, 0)
  assert.ok(eliteAfterRestart.respawnMs > 0)
  for (const secret of [token, ally.token]) {
    const observed = await (await post('look', {}, secret)).json()
    assert.deepEqual(
      observed.hunts.filter((h) => h.earned).map((h) => h.id),
      [hunt.id]
    )
    assert.equal(observed.self.xp, 25 + reward)
  }
})

test('browser and SDK opt into the same durable ordered party using only public aliases', async (t) => {
  const worker = await testWorld(t)
  const sdk = new Client({ name: 'party-proof', version: '1' })
  await sdk.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  t.after(() => sdk.close())
  const tool = (name, args) => sdk.callTool({ name, arguments: args })
  const browser = (op, body, token) =>
    fetch(worker.origin + '/world/' + op, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: 'Bearer ' + token })
      },
      body: JSON.stringify(body)
    })
  const legacy = await (await browser('join', { name: 'Marshal', role: 'warden' })).json()
  assert.ok(!('party' in legacy || 'battle' in legacy || 'town' in legacy))
  for (const party of [
    ['private-label'],
    ['Pathfinder', 'Pathfinder'],
    ['Marshal'],
    ['Aegis', 'Thorn', 'Goldveil', 'Augur']
  ]) {
    assert.equal((await browser('join', { name: 'Marshal', role: 'warden', party })).status, 400)
  }
  const team = ['Runekeeper', 'Pathfinder', 'Aegis']
  const edit = { token: legacy.token, rev: 0, action: 'party', party: team, brief: true }
  const compact = (await tool('act_in_world', edit)).structuredContent
  assert.deepEqual(
    compact.party.map((m) => m.name),
    ['Marshal', ...team]
  )
  assert.ok(!('players' in compact))
  const { token, self } = legacy
  const ordered = await browser(
    'act',
    { rev: 0, action: 'party', party: [...team].reverse() },
    token
  )
  assert.equal(ordered.status, 409)
  const same = await (await browser('act', { rev: 0, action: 'party', party: team }, token)).json()
  assert.deepEqual(same.party, compact.party)
  assert.equal(same.self.rev, 1)
  await delay(350)
  const start = (
    await tool('act_in_world', { token, rev: 1, action: 'engage', target: 'e-0', brief: true })
  ).structuredContent
  assert.deepEqual(start.battle, { target: 'e-0', turn: 1, slot: 0 })
  const entry = (await tool('enter_world', { name: 'Solo', role: 'seer', party: [] }))
    .structuredContent
  assert.deepEqual(entry.party, [{ name: 'Solo', role: 'seer' }])
  const invalid = await tool('act_in_world', { token, action: 'flee', target: 'e-0', rev: 2 })
  assert.ok(invalid.isError)
  await worker.restart()
  const watch = await (await browser('watch', { id: self.id, replay: true })).json()
  assert.deepEqual(watch.battle, start.battle)
  assert.deepEqual(watch.party, start.party)
  for (const member of watch.party) assert.deepEqual(Object.keys(member).sort(), ['name', 'role'])
  assert.ok(!JSON.stringify(watch).includes(token))
  assert.equal(watch.replay.length, 2)
})

test('a pre-training party upgrades in workerd and exposes its benched build through the SDK', async (t) => {
  const worker = await testWorld(t)
  async function connect() {
    const client = new Client({ name: 'training-proof', version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
    t.after(() => client.close())
    return client
  }
  let sdk = await connect()
  const call = (name, args) => sdk.callTool({ name, arguments: args })
  const { self, token } = (await call('enter_world', { name: 'Marshal', role: 'warden', party: [] })).structuredContent
  await worker.stop()
  const file = (await readdir(worker.stateDirectory, { recursive: true }))
    .find((f) => f.endsWith('.sqlite') && f.includes('WorldRoom'))
  const db = new DatabaseSync(join(worker.stateDirectory, file))
  try {
    db.exec('ALTER TABLE parties DROP COLUMN glasswing; ALTER TABLE parties DROP COLUMN setup; UPDATE players SET level=3,xp=100')
  } finally {
    db.close()
  }
  await worker.restart()
  sdk = await connect()
  const inspect = async () => (await call('inspect_world', { token })).structuredContent
  const initial = await inspect()
  assert.deepEqual(initial.tactics.training, { Glasswing: null, Ironwright: null, Pathfinder: null, Marshal: null })
  assert.ok(initial.tactics.legalActions.includes('train'))
  const args = { action: 'train', token, rev: 0, member: 'Glasswing', skill: 'trace', brief: true }
  for (const invalid of [{ member: 'Pathfinder' }, { skill: 'echo' }, { action: 'guard' }, { skill: undefined }])
    assert.ok((await call('act_in_world', { ...args, ...invalid })).isError)
  const brief = (await call('act_in_world', args)).structuredContent
  assert.deepEqual(brief.tactics.training, { Glasswing: 'trace', Ironwright: null, Pathfinder: null, Marshal: null })
  assert.ok(!('events' in brief))
  assert.equal((await call('act_in_world', args)).structuredContent.self.rev, 1)
  await worker.restart()
  sdk = await connect()
  assert.deepEqual((await inspect()).tactics.training, brief.tactics.training)
  const watch = (await call('watch_world', { id: self.id, replay: true })).structuredContent
  assert.ok(!('training' in watch.tactics))
  const card = (await call('view_world', { token })).structuredContent
  assert.ok(!('training' in card.tactics))
  assert.doesNotMatch(JSON.stringify([watch, card]), /Glasswing|trace/)
  assert.equal(watch.replay.length, 1)
  assert.equal(watch.replay[0].action, 'train')
  assert.ok(!JSON.stringify(watch).includes(token))
})

test('a continuation pins the same hero across SDK sessions, including retries with a wrong save', async (t) => {
  const worker = await testWorld(t)
  async function connect() {
    const sdk = new Client({ name: 'follow-up-quest', version: '1' })
    await sdk.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
    t.after(() => sdk.close())
    return sdk
  }
  const first = await connect()
  const args = { name: 'Marshal', role: 'warden', party: ['Glasswing'] }
  const create = async () =>
    (await first.callTool({ name: 'enter_world', arguments: args })).structuredContent
  const original = await create()
  const other = await create()
  const next = await connect()
  const call = (name, data) => next.callTool({ name, arguments: data })
  const expectedHero = original.self.id
  const right = { token: original.token, expectedHero }
  const wrong = { token: other.token, expectedHero }
  const step = { action: 'engage', target: 'e-0', rev: 0, brief: true }
  for (const tool of ['inspect_world', 'view_world', 'act_in_world']) {
    const failure = await call(tool, { ...wrong, ...(tool === 'act_in_world' && step) })
    assert.ok(failure.isError)
    assert.match(failure.content[0].text, /different hero/i)
    assert.ok(!JSON.stringify(failure).includes(other.self.id))
  }
  assert.equal((await call('inspect_world', { token: other.token })).structuredContent.self.rev, 0)
  const resumed = (await call('inspect_world', right)).structuredContent
  assert.equal(resumed.self.id, expectedHero)
  assert.equal(resumed.party[1].name, 'Glasswing')
  assert.equal((await call('act_in_world', { ...right, ...step })).structuredContent.self.rev, 1)
  const retry = await call('act_in_world', { ...right, ...step, expectedHero: other.self.id })
  assert.ok(retry.isError)
  assert.equal((await call('view_world', right)).structuredContent.battle.turn, 1)
})

test('SDK companion uses its own bearer and captain watch, browser assigns privately', async (t) => {
  const worker = await testWorld(t)
  const sdk = new Client({ name: 'guest-controller', version: '1' })
  await sdk.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  t.after(() => sdk.close())
  const tool = (name, args) => sdk.callTool({ name, arguments: args })
  const guest = (await tool('enter_world', { name: 'Glasswing', role: 'seer' })).structuredContent
  // Two private saves can have precisely the same public name and role.
  const twin = (await tool('enter_world', { name: 'Glasswing', role: 'seer' })).structuredContent
  const pin = { token: guest.token, expectedHero: guest.self.id }
  const mixed = { ...pin, token: twin.token }
  const mismatch = async (name, data) => {
    const result = await tool(name, data)
    assert.ok(result.isError)
    assert.match(result.content[0].text, /different hero/i)
    assert.ok(!JSON.stringify(result).includes(twin.self.id))
  }
  await mismatch('inspect_world', mixed)
  assert.equal((await tool('inspect_world', pin)).structuredContent.self.id, guest.self.id)
  const lead = (await tool('enter_world', { name: 'Marshal', role: 'warden', party: ['Glasswing'] })).structuredContent
  const response = await fetch(worker.origin + '/world/act', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + lead.token, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'assign', rev: 0, member: 'Glasswing', controller: guest.self.id })
  })
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).tactics.controllers, { Glasswing: guest.self.id })
  const owner = (await tool('inspect_world', { token: lead.token })).structuredContent
  assert.equal(owner.tactics.controllers.Glasswing, guest.self.id)
  const card = (await tool('view_world', { token: lead.token })).structuredContent
  assert.ok(!('controllers' in card.tactics))
  const act = async (rev, action, more = {}) => {
    await delay(320)
    const r = await tool('act_in_world', { token: lead.token, rev, action, ...more })
    assert.ok(!r.isError)
  }
  await act(1, 'engage', { target: 'e-0' })
  await act(2, 'guard')
  const watch = (await tool('watch_world', { id: lead.self.id })).structuredContent
  assert.ok(watch.party[watch.battle.slot].controlled)
  assert.ok(!('controllers' in watch.tactics))
  const args = { ...pin, captain: lead.self.id, rev: watch.self.rev, action: 'rest' }
  for (const invalid of [{ expectedHero: undefined }, { token: lead.token }, { action: 'flee' }, { action: 'strike' }, { target: 'e-0' }])
    assert.ok((await tool('companion_turn', { ...args, ...invalid })).isError)
  await delay(320)
  await mismatch('companion_turn', { ...args, ...mixed })
  const r = await tool('companion_turn', args)
  assert.ok(!r.isError, JSON.stringify(r.content))
  // The rejected save must not inherit the other Bot's retry receipt.
  await mismatch('companion_turn', { ...args, ...mixed })
  const result = r.structuredContent
  assert.equal(result.self.id, lead.self.id)
  assert.equal(result.self.rev, watch.self.rev + 1)
  assert.equal(result.battle.slot, 0)
  assert.ok(!('controllers' in result.tactics || 'token' in result))
  await act(result.self.rev, 'guard')
  const next = result.self.rev + 1
  await delay(320)
  const race = await Promise.all([
    tool('companion_turn', { ...args, action: 'guard', rev: next }),
    tool('act_in_world', { token: lead.token, action: 'guard', rev: next })
  ])
  assert.equal(race.filter((r) => !r.isError).length, 1)
  assert.match(race.find((r) => r.isError).content[0].text, /409/)
  const after = (await tool('watch_world', { id: lead.self.id, replay: true })).structuredContent
  assert.equal(after.self.rev, next + 1)
  assert.equal(after.replay.filter((r) => r.before.rev === next).length, 1)
  assert.equal(after.replay[0].via, undefined) // setup stays anonymous
  assert.deepEqual(after.replay.slice(1).map(e => e.via), [
    'act_in_world', 'act_in_world', 'companion_turn', 'act_in_world',
    race[0].isError ? 'act_in_world' : 'companion_turn'
  ])
  const turns = JSON.stringify(after.replay)
  for (const secret of [guest.self.id, guest.token, lead.token, twin.self.id]) assert.ok(!turns.includes(secret))
})

function assertReadyActions(state, expected) {
  assert.equal(state.status, 'ready')
  assert.deepEqual(state.actions, expected)
  assert.deepEqual(state.tactics.afterCooldown, expected)
  assert.deepEqual(state.tactics.legalActions, state.tactics.cooldownMs ? [] : expected)
}

test('expedition choices distinguish solo, unlinked and legacy captains without changing ordinary reads', async t => {
  const worker = await testWorld(t)
  const client = new Client({ name: 'ready-actions', version: '1' })
  t.after(() => client.close())
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  async function play(name, args) {
    const r = await client.callTool({ name, arguments: args })
    assert.ok(!r.isError, r.content[0]?.text)
    return r.structuredContent
  }
  for (const party of [undefined, [], ['Glasswing']]) {
    const { self, token } = await play('enter_world', { name: 'Marshal', role: 'warden', party })
    const auth = { token, expectedHero: self.id }
    const wait = () => play('await_party_turn', { ...auth, captain: self.id, startRev: 0, startKills: 0 })
    const field = await wait()
    assertReadyActions(field, party ? ['move', 'engage', 'rest'] : ['move', 'rest'])
    const ordinary = party ? ['move', 'engage', 'rest', 'party', ...(party.length ? ['assign'] : [])]
      : ['move', 'strike', 'guard', 'mark', 'rest']
    for (const s of [await play('inspect_world', auth), await play('watch_world', { id: self.id })]) {
      assert.deepEqual(s.actions, ordinary)
      assert.deepEqual(s.tactics.legalActions, ordinary)
      assert.deepEqual(s.tactics.afterCooldown, ordinary)
    }
    if (!party) continue
    const entered = await play('act_in_world', { ...auth, action: 'engage', rev: 0,
      target: 'e-0', expedition: field.expedition })
    await waitForCooldown(entered)
    const first = await wait()
    const combat = ['strike', 'mark', 'guard', 'rest', 'flee']
    assertReadyActions(first, combat)
    await play('act_in_world', { ...auth, action: 'guard', rev: 1, expedition: first.expedition })
    const next = await wait()
    assert.equal(next.battle.slot, party.length)
    assertReadyActions(next, combat)
    await waitForCooldown(next)
    const recovered = await wait()
    assert.equal(recovered.tactics.cooldownMs, 0)
    assertReadyActions(recovered, combat)
    const fled = await play('act_in_world', { ...auth, action: 'flee', rev: 2, expedition: recovered.expedition })
    assert.equal(fled.battle, null)
    assertReadyActions(await wait(), ['move', 'engage', 'rest'])
  }
})

test('independent workerd SDK sessions wait for committed party turns and revocations', async (t) => {
  const worker = await testWorld(t)
  async function connect(name) {
    const c = new Client({ name, version: '1' })
    await c.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
    t.after(() => c.close())
    return (name, args) => c.callTool({ name, arguments: args })
  }
  const lead = await connect('captain-chat')
  const guest = await connect('guest-chat')
  const l = (await lead('enter_world', { name: 'Marshal', role: 'warden', party: ['Glasswing'] })).structuredContent
  const g = (await guest('enter_world', { name: 'Glasswing', role: 'seer' })).structuredContent
  const auth = (hero) => ({ token: hero.token, expectedHero: hero.self.id })
  const baseline = { captain: l.self.id, startRev: 1, startKills: 0 }
  const wait = (chat, hero, extra = {}) => chat('await_party_turn', { ...auth(hero), ...baseline, ...extra })
  const act = async (rev, action, more = {}) => {
    await delay(320)
    const r = await lead('act_in_world', { ...auth(l), rev, action, ...more })
    assert.ok(!r.isError, JSON.stringify(r.content))
    return r.structuredContent
  }
  const assign = { member: 'Glasswing', controller: g.self.id }
  await act(0, 'assign', assign)
  assert.ok((await wait(guest, g, { startRev: 0 })).isError)
  for (const extra of [{ startRev: 2 }, { startKills: 1 }, { expectedHero: l.self.id }, { waitMs: 15001 }])
    assert.ok((await wait(guest, g, extra)).isError)
  const field = (await wait(lead, l)).structuredContent
  assertReadyActions(field, ['move', 'engage', 'rest'])
  assert.deepEqual(field.expedition, { startRev: 1, startKills: 0, battleTarget: null })
  const enter = { ...auth(l), rev: 1, action: 'engage', target: 'e-0', expedition: field.expedition }
  assert.ok((await lead('act_in_world', { ...enter, expectedHero: undefined })).isError)
  const browser = await fetch(worker.origin + '/world/act', {
    method: 'POST', headers: { authorization: 'Bearer ' + l.token, 'content-type': 'application/json' },
    body: JSON.stringify({ rev: 1, action: 'engage', target: 'e-0', expedition: field.expedition })
  })
  assert.equal(browser.status, 400)
  assert.ok(!('controllers' in field.tactics || 'token' in field))
  assert.deepEqual((await wait(guest, g, { waitMs: 5 })).structuredContent, { status: 'waiting' })

  for (const [action, extra] of [
    ['party', { party: ['Glasswing'] }], ['assign', { member: 'Glasswing', controller: null }],
    ['train', { member: 'Glasswing', skill: 'trace' }], ['strike', { target: 'e-0' }]
  ]) {
    const r = await lead('act_in_world', { ...auth(l), rev: 1, action, ...extra, expedition: field.expedition })
    assert.match(r.content[0].text, /unavailable in this expedition/)
  }
  const waiting = wait(guest, g)
  await act(1, 'engage', { target: 'e-0', expedition: field.expedition })
  assert.match((await wait(guest, g, { waitMs: 1 })).content[0].text, /429/)
  await act(2, 'guard')
  const ready = (await waiting).structuredContent
  assert.equal(ready.status, 'ready')
  const linkedChoices = ['strike', 'mark', 'guard', 'rest']
  assertReadyActions(ready, linkedChoices)
  assert.equal(ready.battle.slot, 1)
  assert.equal(ready.self.rev, 3)
  assert.ok(ready.tactics.cooldownMs > 0)
  assert.ok(!('controllers' in ready.tactics || 'training' in ready.tactics))
  assert.deepEqual(ready.expedition, { ...field.expedition, battleTarget: 'e-0' })
  const captainWait = wait(lead, l)
  await waitForCooldown(ready)
  const recovered = (await wait(guest, g)).structuredContent
  assert.equal(recovered.tactics.cooldownMs, 0)
  assertReadyActions(recovered, linkedChoices)
  const ordinary = (await guest('watch_world', { id: l.self.id })).structuredContent
  assert.ok(ordinary.tactics.legalActions.includes('flee'))
  assert.ok((await guest('companion_turn', { ...auth(g), captain: l.self.id, rev: 3,
    action: 'flee', expedition: ready.expedition })).isError)
  assert.ok((await lead('act_in_world', { ...auth(l), rev: 3, action: 'rest', expedition: ready.expedition })).isError)
  const guestArgs = { ...auth(g), captain: l.self.id, rev: 3, action: 'guard', expedition: ready.expedition }
  const turn = await guest('companion_turn', guestArgs)
  assert.ok(!(await guest('companion_turn', guestArgs)).isError)
  for (const expedition of [undefined, field.expedition, { ...ready.expedition, startRev: 2 }])
    assert.ok((await guest('companion_turn', { ...guestArgs, expedition })).isError)
  assert.ok(!turn.isError)
  const captainTurn = (await captainWait).structuredContent
  assertReadyActions(captainTurn, ['strike', 'mark', 'guard', 'rest', 'flee'])
  assert.equal(captainTurn.self.rev, 4)

  const revoked = wait(guest, g)
  await act(4, 'flee')
  await act(5, 'assign', { ...assign, controller: null })
  assert.match((await revoked).content[0].text, /403/)
  await act(6, 'assign', assign)
  assert.match((await wait(guest, g)).content[0].text, /403/)
  assert.deepEqual((await wait(guest, g, { startRev: 7, waitMs: 1 })).structuredContent, { status: 'waiting' })
  // A different hero can end the enemy life without advancing the captain's revision.
  await act(7, 'engage', { target: 'e-0' })
  await act(8, 'strike', { target: 'e-0' })
  const ally = await connect('ally-chat')
  const a = (await ally('enter_world', { name: 'Ally', role: 'warden' })).structuredContent
  const staleGrant = await guest('companion_turn', {
    ...auth(g), captain: l.self.id, rev: 9, action: 'rest', expedition: ready.expedition
  })
  assert.match(staleGrant.content[0].text, /403/)
  const afterKill = wait(lead, l, { startRev: 7 })
  await delay(50)
  assert.match((await wait(lead, l, { startRev: 7, waitMs: 1 })).content[0].text, /429/)
  const kill = await ally('act_in_world', { ...auth(a), rev: 0, action: 'strike', target: 'e-0' })
  assert.ok(!kill.isError)
  const backInField = (await afterKill).structuredContent
  assertReadyActions(backInField, ['move', 'rest'])
  assert.equal(backInField.self.rev, 9)
  assert.equal(backInField.self.kills, 1)
  assert.equal(backInField.battle, null)
  const stale = await guest('companion_turn', {
    ...auth(g), captain: l.self.id, rev: 9, action: 'rest',
    expedition: { ...ready.expedition, startRev: 7 }
  })
  assert.ok(stale.isError)
  assert.equal(stale.content[0].text, 'REPLAN 409 Expedition battle changed.')
  const expiredSignal = await guest('companion_turn', {
    ...auth(g), captain: l.self.id, rev: 9, action: 'guard',
    expedition: { ...ready.expedition, startRev: 7 },
    signal: { kind: 'flare', captain: l.self.id, rev: 9, target: 'e-0',
      hp: 1, cost: 1, binding: '0'.repeat(64), learnedRev: 0 }
  })
  assert.ok(expiredSignal.isError)
  assert.doesNotMatch(expiredSignal.content[0].text, /REPLAN/)
  const wrongSeat = await lead('act_in_world', {
    ...auth(l), rev: 9, action: 'rest', expedition: { ...ready.expedition, startRev: 7 }
  })
  assert.ok(wrongSeat.isError)
  assert.doesNotMatch(wrongSeat.content[0].text, /REPLAN/)
  const second = { startRev: 7 }
  await waitForCooldown(backInField)
  const missed = { rev: 9, action: 'engage', target: 'e-0', expedition: backInField.expedition }
  const unavailable = await lead('act_in_world', { ...auth(l), ...missed })
  assert.ok(unavailable.isError)
  assert.equal(unavailable.content[0].text, 'REPLAN 409 Enemy unavailable or out of range.')
  for (const overrides of [
    { expedition: undefined }, { expectedHero: g.self.id }, { rev: 8 }, { target: 'e-99' }, { opener: 'Glasswing' },
    { expedition: { ...missed.expedition, battleTarget: 'e-2' } }
  ]) {
    const denied = await lead('act_in_world', { ...auth(l), ...missed, ...overrides })
    assert.ok(denied.isError)
    assert.doesNotMatch(denied.content[0].text, /REPLAN/)
  }
  const fresh = (await wait(lead, l, second)).structuredContent
  assert.deepEqual(fresh.self, backInField.self)
  const waitingAgain = wait(guest, g, second)
  // From spawn e-2 can be 15.56 away, just beyond a 12-unit stride plus 3.5 contact.
  // Stay inside town for one step, then its entire orbit is within a single stride.
  const approach = await act(9, 'move', { x: -5, z: 1, expedition: fresh.expedition })
  assert.equal(approach.battle, null)
  const closer = (await wait(lead, l, second)).structuredContent
  assert.equal(closer.self.rev, 10)
  const next = closer.enemies.find(e => e.id === 'e-2')
  const opened = await act(10, 'move', { x: next.x, z: next.z, expedition: closer.expedition })
  assert.equal(opened.battle.target, next.id)
  const attack = (await wait(lead, l, second)).structuredContent
  await act(11, 'strike', { target: next.id, expedition: attack.expedition })
  const resumed = (await waitingAgain).structuredContent
  assert.equal(resumed.status, 'ready')
  assertReadyActions(resumed, linkedChoices)
  assert.equal(resumed.self.rev, 12)
  assert.equal(resumed.expedition.battleTarget, next.id)
  await waitForCooldown(resumed)
  const decision = { ...auth(g), captain: l.self.id, rev: 12, action: 'strike',
    target: next.id, expedition: resumed.expedition }
  const result = await guest('companion_turn', decision)
  assert.ok(!result.isError)
  assert.equal(result.structuredContent.self.rev, 13)
  assert.deepEqual((await guest('companion_turn', decision)).structuredContent.self, result.structuredContent.self)
  for (const [chat, hero] of [[lead, l], [guest, g]]) {
    const done = (await wait(chat, hero, second)).structuredContent
    assert.equal(done.status, 'finished')
    assert.equal(done.reason, 'kill_limit')
    assert.equal(done.self.kills, 2)
    assert.equal(done.self.xp, 50)
  }
  const personal = (await guest('inspect_world', auth(g))).structuredContent
  // The earlier effective Guard at rev 3 still qualified when the ally finished.
  // Neither the stale Rest nor the duplicate Strike adds a third payment.
  assert.equal(personal.self.xp, 50)
  assert.deepEqual(personal.tactics.assists.map(a => [a.captain, a.rev, a.action, a.earned]), [
    [l.self.id, 12, 'strike', 25],
    [l.self.id, 3, 'guard', 25]
  ])
})

test('release-16 room upgrades, then two assigned Bots pass Volley to Challenge on the captain ledger', async t => {
  const worker = await testWorld(t)
  async function chat() {
    const c = new Client({ name: 'formation-trial', version: '1' })
    await c.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
    t.after(() => c.close())
    return async (name, args) => {
      const r = await c.callTool({ name, arguments: args })
      assert.ok(!r.isError, JSON.stringify(r.content))
      return r.structuredContent
    }
  }
  let lead = await chat()
  const glass = await lead('enter_world', { name: 'Glasswing', role: 'seer', party: ['Pathfinder', 'Ironwright'] })
  const ranger = await lead('enter_world', { name: 'Pathfinder', role: 'ranger' })
  const warden = await lead('enter_world', { name: 'Ironwright', role: 'warden' })
  await worker.stop()
  const file = (await readdir(worker.stateDirectory, { recursive: true })).find(f => f.endsWith('.sqlite') && f.includes('WorldRoom'))
  const db = new DatabaseSync(join(worker.stateDirectory, file))
  try {
    db.exec("ALTER TABLE parties DROP COLUMN ironwright; ALTER TABLE parties DROP COLUMN pathfinder; UPDATE parties SET glasswing='trace'; UPDATE enemies SET hp=120,maxHp=120,life=7 WHERE id='e-0'")
    db.prepare("UPDATE players SET xp=100,level=3 WHERE id=?").run(glass.self.id)
  } finally { db.close() }
  await worker.restart()
  lead = await chat()
  const [path, iron] = await Promise.all([chat(), chat()])
  const auth = g => ({ token: g.token, expectedHero: g.self.id })
  const captain = glass.self.id
  const target = { target: 'e-0' }
  let rev = 0
  async function turn(send, name, args) {
    await delay(320)
    const body = { ...args, rev: rev++ }
    const r = await send(name, body)
    assert.equal((await send(name, body)).self.rev, rev)
    return r
  }
  const act = (action, extra) => turn(lead, 'act_in_world', { ...auth(glass), action, ...extra })
  const guest = (send, g, action) => turn(send, 'companion_turn', { ...auth(g), captain, action, ...target })
  const inspect = () => lead('inspect_world', auth(glass))
  const training = (await inspect()).tactics.training
  assert.deepEqual(training, { Glasswing: 'trace', Ironwright: null, Pathfinder: null })
  for (const [member, skill, g] of [['Pathfinder','volley',ranger], ['Ironwright','challenge',warden]]) {
    await act('assign', { member, controller: g.self.id })
    assert.equal((await act('train', {member, skill, brief:true})).tactics.training[member], skill)
  }
  await act('engage', target)
  const primed = await act('mark', target)
  assert.equal(primed.battle.setup,'trace')
  const strike = await guest(path, ranger, 'strike')
  assert.equal(strike.battle.setup,'volley')
  const enemy = s => s.enemies.find(e => e.id === target.target)
  assert.equal(enemy(primed).hp - enemy(strike).hp,19)
  assert.equal(enemy(strike).forecast.markDamage,17)
  const mark = await guest(iron, warden, 'mark')
  assert.equal(mark.battle.setup,'challenge')
  assert.equal(enemy(strike).hp - enemy(mark).hp,17)
  const last = await act('strike', target)
  assert.equal(enemy(mark).hp - enemy(last).hp,22)
  const watched = await lead('watch_world', { id: captain, replay:true })
  for (const s of [strike,mark,watched]) {
    assert.ok(!('training' in s.tactics || 'controllers' in s.tactics))
    assert.ok(!('prepares' in enemy(s).forecast))
    assert.ok(!JSON.stringify(s.replay ?? []).includes(ranger.self.id))
  }
  assert.deepEqual(watched.replay.slice(-3).map(r => [r.applied, r.setup]), [
    [undefined,'volley'], ['volley','challenge'], ['challenge',undefined]
  ])
  assert.equal((await path('inspect_world',auth(ranger))).self.rev,0)
})

test('private drill via SDK and browser uses one guarded training receipt across restart', async t => {
  const worker = await testWorld(t)
  async function connect() {
    const client = new Client({ name: 'drill-proof', version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
    t.after(() => client.close())
    return (name, args) => client.callTool({ name, arguments: args })
  }
  let call = await connect()
  const play = async (name, args) => {
    const r = await call(name, args)
    assert.ok(!r.isError, r.content[0]?.text)
    return r.structuredContent
  }
  const post = (op, body, token) =>
    fetch(worker.origin + '/world/' + op, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
      body: JSON.stringify(body)
    })
  const captain = await play('enter_world', {
    name: 'Marshal',
    role: 'warden',
    party: ['Ironwright', 'Pathfinder']
  })
  const guest = await play('enter_world', { name: 'Ironwright', role: 'warden' })
  const auth = { token: captain.token, expectedHero: captain.self.id }
  const inspect = () => play('inspect_world', auth)
  const assign = { action: 'assign', member: 'Ironwright', controller: guest.self.id }
  await play('act_in_world', { ...auth, ...assign, rev: 0 })
  const changeFixture = async fn => {
    await worker.stop()
    const file = (await readdir(worker.stateDirectory, { recursive: true })).find(
      f => f.endsWith('.sqlite') && f.includes('WorldRoom')
    )
    const db = new DatabaseSync(join(worker.stateDirectory, file))
    try {
      fn(db)
    } finally {
      db.close()
    }
    await worker.restart()
    call = await connect()
  }
  await changeFixture(db =>
    db.prepare("UPDATE players SET xp=100,level=3,sigil='stone' WHERE id=?").run(captain.self.id)
  )
  const initial = await inspect()
  const drill = initial.tactics.drill
  assert.deepEqual(drill.cover, { early: [82, 15], late: [82, 15] })
  assert.deepEqual((await (await post('look', {}, captain.token)).json()).tactics.drill, drill)
  const redact = s => {
    assert.equal(s.tactics.drill, undefined)
    assert.ok(!JSON.stringify(s).includes('"basis"'))
  }
  redact(await play('view_world', auth))
  redact(await play('watch_world', { id: captain.self.id, replay: true }))
  redact(
    await play('await_party_turn', {
      ...auth,
      captain: captain.self.id,
      startRev: 1,
      startKills: 0,
      waitMs: 5
    })
  )
  const old = { rev: 1, action: 'train', member: 'Ironwright', skill: 'cover', drill: drill.basis }
  // XP can arrive as an assist, between inspect and act, without a captain action.
  await changeFixture(db => {
    for (const table of ['events', 'receipts', 'hero_replay'])
      assert.equal(db.prepare('SELECT count(*) AS n FROM ' + table).get().n, 1)
    db.prepare('UPDATE players SET xp=150,level=4 WHERE id=?').run(captain.self.id)
  })
  await waitForCooldown(await inspect())
  assert.equal((await post('act', old, captain.token)).status, 409)
  assert.ok((await call('act_in_world', { ...auth, ...old })).isError)
  const request = { ...old, drill: (await inspect()).tactics.drill.basis }
  for (const diff of [{ hero: guest.self.id }, { hp: 2 }, { sigil: 'ember' }]) {
    assert.equal(
      (await post('act', { ...request, drill: { ...request.drill, ...diff } }, captain.token)).status,
      409
    )
  }
  // A cleared then reissued grant has the same visible owner but invalidates the old preparation.
  const cleared = await play('act_in_world', { ...auth, ...assign, controller: null, rev: 1 })
  await waitForCooldown(cleared)
  await play('act_in_world', { ...auth, ...assign, rev: 2 })
  assert.equal((await post('act', request, captain.token)).status, 409)
  const refreshed = await inspect()
  const fresh = refreshed.tactics.drill
  const body = { ...old, rev: 3, drill: fresh.basis }
  await waitForCooldown(refreshed)
  const accepted = await play('act_in_world', { ...auth, ...body, brief: true })
  redact(accepted)
  assert.equal(accepted.self.rev, 4)
  assert.equal(accepted.tactics.training.Ironwright, 'cover')
  assert.deepEqual(accepted.tactics.controllers, initial.tactics.controllers)
  await changeFixture(db => {
    assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE action='train'").get().n, 1)
    assert.equal(db.prepare('SELECT count(*) AS n FROM companion_credit').get().n, 0)
  })
  const retry = await (await post('act', body, captain.token)).json()
  redact(retry)
  assert.deepEqual(retry.self, accepted.self)
  assert.equal(
    (await post('act', { ...body, drill: { ...body.drill, hp: 1 } }, captain.token)).status,
    409
  )
  for (const change of [{ action: 'rest' }, { member: 'Glasswing', skill: 'trace' }, { rev: 5 }])
    assert.equal((await post('act', { ...body, ...change }, captain.token)).status, 400)
  const watched = await (await post('watch', { id: captain.self.id, replay: true })).json()
  redact(watched)
  assert.equal(watched.replay.filter(e => e.action === 'train').length, 1)
  assert.ok(!JSON.stringify(watched.replay).includes('cover'))
  await waitForCooldown(watched)
  // The server must reject the old window even with the current revision after restart.
  const stale = await call('act_in_world', {
    ...auth, action: 'rest', rev: 4,
    expedition: { startRev: 3, startKills: 0, battleTarget: null }
  })
  assert.ok(stale.isError, 'old expedition spent a turn after captain training')
  assert.equal(stale.content[0].text, '409 Expedition finished: training_changed')
  const freshRun = await play('await_party_turn', {
    ...auth, captain: captain.self.id, startRev: 4, startKills: 0
  })
  assert.equal(freshRun.status, 'ready')
  assert.deepEqual(freshRun.self, accepted.self)
  const engaged = await play('act_in_world', {
    ...auth, action: 'engage', rev: 4, target: 'e-0', expedition: freshRun.expedition
  })
  await waitForCooldown(engaged)
  const guarded = await play('act_in_world', { ...auth, action: 'guard', rev: 5 })
  await waitForCooldown(guarded)
  const delegated = await play('companion_turn', {
    token: guest.token,
    expectedHero: guest.self.id,
    captain: captain.self.id,
    action: 'guard',
    rev: 6
  })
  redact(delegated)
  assert.equal(delegated.battle.setup, 'cover')
})

test('a synthetic Marshal chat learns First Command from its pinned private inspection, then plays against a changing phase', async t => {
  const worker = await testWorld(t)
  let client
  async function connect() {
    client = new Client({ name: 'marshal-quest-proof', version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp?world=v1', worker.origin)))
  }
  t.after(async () => client?.close())
  await connect()
  const list = (await client.listTools()).tools
  assert.equal(list.length, 8)
  assert.deepEqual(
    list.find(x => x.name === 'act_in_world').inputSchema.properties.skill.enum.slice(-2),
    ['vanguard', 'regroup']
  )
  const call = (name, args) => client.callTool({ name, arguments: args })
  async function play(name, args) {
    const r = await call(name, args)
    assert.ok(!r.isError, r.content[0]?.text)
    return r.structuredContent
  }
  const captain = await play('enter_world', { name: 'Marshal', role: 'warden', party: ['Pathfinder'] })
  const guest = await play('enter_world', { name: 'Pathfinder', role: 'ranger' })
  const ally = await play('enter_world', { name: 'Ash', role: 'seer', party: ['Marshal'] })
  const auth = { expectedHero: captain.self.id, token: captain.token }
  const inspect = () => play('inspect_world', auth)
  const hide = s => {
    assert.equal(s.tactics.firstCommand, undefined)
    assert.equal(s.tactics.controllers, undefined)
    assert.equal(s.tactics.training, undefined)
  }
  assert.equal((await inspect()).tactics.firstCommand, undefined)
  await play('act_in_world', {
    ...auth,
    action: 'assign',
    member: 'Pathfinder',
    controller: guest.self.id,
    rev: 0
  })
  const hunt = hunts.find(h => h.name === 'Mire Lantern')
  async function fixture(fn) {
    await client.close()
    await worker.stop()
    const file = (await readdir(worker.stateDirectory, { recursive: true })).find(
      f => f.endsWith('.sqlite') && f.includes('WorldRoom')
    )
    const db = new DatabaseSync(join(worker.stateDirectory, file))
    try {
      fn(db)
    } finally {
      db.close()
    }
    await worker.restart()
    await connect()
  }
  await fixture(db => {
    db.exec(
      "ALTER TABLE parties DROP COLUMN marshal; UPDATE players SET xp=100,level=3; UPDATE parties SET glasswing='trace'"
    )
    db.prepare('UPDATE players SET xp=75,level=2 WHERE id=?').run(guest.self.id)
  })
  const beforeAttune = await inspect()
  assert.equal(beforeAttune.tactics.firstCommand, undefined)
  await waitForCooldown(beforeAttune)
  await play('act_in_world', { ...auth, action: 'attune', sigil: 'ember', rev: 1 })
  const first = await inspect()
  assert.deepEqual(first.tactics.firstCommand.rescue.regroup, [
    [13, 33],
    [1, 18],
    [1, 0]
  ])
  const body = { ...auth, action: 'train', rev: 2, member: 'Marshal', skill: 'regroup' }
  const rejectTrain = async (args, reason) => {
    const rejected = await call('act_in_world', args)
    assert.equal(rejected.isError, true)
    assert.match(rejected.content[0].text, reason)
  }
  await rejectTrain(body, /400 Invalid act parameters/)
  const ready = await play('await_party_turn', {
    ...auth,
    captain: captain.self.id,
    startRev: 2,
    startKills: 0,
    waitMs: 1
  })
  hide(ready)
  await rejectTrain({ ...body, drill: first.tactics.firstCommand.basis, expedition: ready.expedition },
    /409 Action unavailable in this expedition/)
  hide(await play('view_world', auth))
  hide(await play('watch_world', { id: captain.self.id, replay: true }))
  // Outside XP can change the level without spending the pending captain revision.
  await fixture(db => db.prepare('UPDATE players SET xp=150,level=4 WHERE id=?').run(captain.self.id))
  const refreshed = await inspect()
  await waitForCooldown(refreshed)
  await rejectTrain({ ...body, drill: first.tactics.firstCommand.basis }, /409 Rehearsal changed/)
  const args = { ...body, drill: refreshed.tactics.firstCommand.basis }
  const learned = await play('act_in_world', args)
  assert.equal(learned.self.rev, 3)
  assert.equal(learned.tactics.firstCommand, undefined)
  await fixture(db => {
    assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE action='train'").get().n, 1)
    db.prepare('UPDATE players SET x=?,z=?').run(hunt.x, hunt.z)
    db.prepare('UPDATE players SET hp=13 WHERE id=?').run(captain.self.id)
    db.prepare('UPDATE enemies SET hp=60 WHERE id=?').run(hunt.id)
    db.prepare('INSERT INTO elite_counters(enemy,phase) VALUES(?,1)').run(hunt.id)
  })
  assert.equal((await play('act_in_world', args)).self.rev, 3)
  const learnedLook = await inspect()
  assert.equal(learnedLook.tactics.training.Glasswing, 'trace')
  assert.equal(learnedLook.tactics.training.Marshal, 'regroup')
  assert.deepEqual(learnedLook.tactics.controllers, first.tactics.controllers)
  assert.equal((await play('inspect_world', { token: guest.token })).self.xp, 75)
  assert.equal((await play('inspect_world', { token: ally.token })).tactics.training.Marshal, undefined)
  const target = { target: hunt.id }
  const enemy = s => s.enemies.find(e => e.id === hunt.id)
  await waitForCooldown(learnedLook)
  const enter = await play('act_in_world', { ...auth, action: 'engage', rev: 3, ...target })
  assert.equal(enemy(enter).forecast.charged, false)
  const allyEngaged = await play('act_in_world', { token: ally.token, action: 'engage', rev: 0, ...target })
  await waitForCooldown(allyEngaged)
  await play('act_in_world', { token: ally.token, action: 'guard', rev: 1 })
  const charged = await inspect()
  assert.equal(enemy(charged).forecast.charged, true)
  assert.equal(enemy(charged).forecast.restCounterDamage, 12)
  await waitForCooldown(charged)
  const guarded = await play('act_in_world', { ...auth, rev: 4, action: 'rest' })
  assert.equal(guarded.self.hp, 13)
  assert.equal(enemy(guarded).forecast.charged, false)
  await waitForCooldown(guarded)
  const handoff = await play('companion_turn', {
    expectedHero: guest.self.id,
    token: guest.token,
    captain: captain.self.id,
    rev: 5,
    action: 'rest'
  })
  hide(handoff)
  assert.equal(handoff.self.hp, 13)
  const watch = await play('watch_world', { id: captain.self.id, replay: true })
  hide(watch)
  assert.equal(watch.replay.at(-2).applied, 'regroup')
  assert.equal(watch.replay.at(-2).response.damage, 12)
  assert.equal(watch.replay.at(-1).applied, undefined)
  const train = watch.replay.find(x => x.action === 'train')
  assert.ok(!JSON.stringify(train).includes('regroup'))
})

test('Survey Lodge SDK inspection compares eight hunts and spends one pinned move', async t => {
  const worker = await testWorld(t)
  const sdk = new Client({ name: 'local-survey', version: '1' })
  await sdk.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  t.after(() => sdk.close())
  const call = (name, args) => sdk.callTool({ name, arguments: args })
  const ok = async (name, args) => {
    const r = await call(name, args)
    assert.ok(!r.isError, r.content[0].text)
    return r.structuredContent
  }
  let s = await ok('enter_world', { name: 'Marshal', role: 'warden' })
  const auth = { token: s.token, expectedHero: s.self.id }
  const act = async (action, extra) => {
    await waitForCooldown(s)
    s = await ok('act_in_world', { ...auth, rev: s.self.rev, action, ...extra })
  }
  assert.equal((await ok('inspect_world', auth)).tactics.survey, undefined)
  for (let i = 0; i < 5; i++) await act('move', { x: -40, z: -32 })
  assert.equal((await ok('inspect_world', auth)).tactics.survey, undefined)
  await act('party', { party: ['Glasswing'] })
  const read = await ok('inspect_world', auth)
  assert.equal(read.tactics.survey.length, 8)
  assert.equal(read.tactics.survey.find(h => h.id === 'e-40').direct.moves, 3)
  assert.equal(read.tactics.survey.find(h => h.id === 'e-44').direct.moves, 4)
  assert.equal((await ok('watch_world', { id: read.self.id })).tactics.survey, undefined)
  assert.equal((await ok('view_world', auth)).tactics.survey, undefined)
  const { next } = read.tactics.survey[0].detour
  await act('party', { party: [] })
  assert.ok((await call('act_in_world', { ...auth, action: 'move', ...next, rev: read.self.rev })).isError)
  const wrong = await ok('enter_world', { name: 'Marshal', role: 'warden' })
  const bad = await fetch(worker.origin + '/world/act', { method: 'POST', headers: {
    'content-type': 'application/json', authorization: 'Bearer ' + wrong.token, 'x-expected-hero': s.self.id
  }, body: JSON.stringify({ action: 'move', rev: 0, ...next }) })
  assert.equal(bad.status, 409)
  assert.equal((await ok('inspect_world', { token: wrong.token })).self.rev, 0)
  const fresh = await ok('inspect_world', auth)
  await act('move', fresh.tactics.survey[0].detour.next)
  assert.equal(s.self.rev, fresh.self.rev + 1)
  assert.ok(Math.hypot(s.self.x + 40, s.self.z + 32) <= 12.000001)
  assert.equal((await ok('inspect_world', auth)).tactics.survey, undefined)
})

test('Hunt Hall uses existing pinned SDK and browser actions with private persistence across restart', async t => {
  const worker = await testWorld(t)
  const connect = async () => {
    const client = new Client({ name:'local-hunt-hall', version:'1' })
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp',worker.origin)))
    t.after(() => client.close())
    return (name,args) => client.callTool({ name, arguments:args })
  }
  let call = await connect()
  const ok = async (name,args) => {
    const r = await call(name,args)
    assert.ok(!r.isError,r.content[0].text)
    return r.structuredContent
  }
  let s = await ok('enter_world',{name:'Marshal',role:'warden'})
  const auth = {token:s.token, expectedHero:s.self.id}
  const act = async (action,extra={}) => {
    await waitForCooldown(s)
    s = await ok('act_in_world',{...auth, rev:s.self.rev, action,...extra})
  }
  assert.ok((await call('act_in_world',{...auth,rev:0,action:'pin_bell'})).isError)
  for(let i=0;i<5;i++) await act('move',{x:40,z:32})
  await act('party',{party:[]})
  const rev = s.self.rev
  assert.equal(s.tactics.huntHall.status,'available')
  await act('pin_bell',{brief:true})
  assert.equal(s.tactics.huntHall.status,'pinned')
  await worker.restart()
  call = await connect()
  const again = await ok('act_in_world',{...auth,rev,action:'pin_bell'})
  assert.equal(again.self.rev,rev+1)
  assert.equal((await ok('inspect_world',auth)).tactics.huntHall.status,'pinned')
  for (const [name,args] of [['view_world',auth],['watch_world',{id:auth.expectedHero,replay:true}]]) {
    const projection = await ok(name,args)
    assert.doesNotMatch(JSON.stringify(projection),/huntHall|pin_bell|mount_pennant/)
  }
  assert.ok((await call('act_in_world',{...auth,rev:again.self.rev,action:'mount_pennant'})).isError)
  assert.equal(again.self.xp,0)
})

test('Take Point upgrades a saved battle and wakes the assigned opener for a durable SDK turn', async t => {
  const worker = await testWorld(t)
  let client
  async function connect() {
    client = new Client({ name: 'take-point-test', version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  }
  t.after(() => client?.close())
  await connect()
  const call = (name, args) => client.callTool({ name, arguments: args })
  async function play(name, args) {
    const result = await call(name, args)
    assert.ok(!result.isError, result.content[0]?.text)
    return result.structuredContent
  }
  const captain = await play('enter_world', { name: 'Marshal', role: 'warden', party: ['Runekeeper', 'Pathfinder'] })
  const guest = await play('enter_world', { name: 'Pathfinder', role: 'ranger' })
  const auth = { token: captain.token, expectedHero: captain.self.id }
  const guestAuth = { token: guest.token, expectedHero: guest.self.id }
  const act = fields => play('act_in_world', { ...auth, ...fields })
  const assigned = await act({ action: 'assign', member: 'Pathfinder', controller: guest.self.id, rev: 0 })
  await waitForCooldown(assigned)
  const target = 'e-0'
  const plain = { action: 'engage', rev: 1, target }
  const oldBattle = await act(plain)
  async function restart(seed) {
    await client.close()
    await worker.stop()
    if (seed) {
      const saved = (await readdir(worker.stateDirectory, { recursive: true })).find(f => f.endsWith('.sqlite') && f.includes('WorldRoom'))
      const db = new DatabaseSync(join(worker.stateDirectory, saved))
      try { seed(db) } finally { db.close() }
    }
    await worker.restart()
    await connect()
  }
  await restart(db => {
    db.exec('ALTER TABLE parties DROP COLUMN openingSlot; ALTER TABLE events DROP COLUMN companion')
    db.prepare("UPDATE players SET xp=150,level=4,sigil='ember' WHERE id=?").run(captain.self.id)
  })
  const upgraded = await act(plain)
  assert.deepEqual(upgraded.battle, oldBattle.battle)
  await waitForCooldown(upgraded)
  const field = await act({ action: 'flee', rev: 2 })
  await waitForCooldown(field)
  const baseline = { captain: captain.self.id, startRev: 3, startKills: 0 }
  const waiting = play('await_party_turn', { ...guestAuth, ...baseline })
  const engage = { action: 'engage', target, opener: 'Pathfinder', rev: 3 }
  const chosen = await act(engage)
  assert.deepEqual(chosen.battle, { target, turn: 1, slot: 2 })
  assert.equal(chosen.party[2].controlled, true)
  const ready = await waiting
  assert.equal(ready.status, 'ready')
  assert.equal(ready.tactics.controllers, undefined)
  await restart()
  assert.deepEqual((await act(engage)).battle, chosen.battle)
  for (const other of [plain, { ...engage, opener: 'Runekeeper' }]) {
    assert.equal((await call('act_in_world', { ...auth, ...other, rev: 3 })).isError, true)
  }
  const played = await play('companion_turn', {
    ...guestAuth, captain: captain.self.id, rev: 4, action: 'strike', target, expedition: ready.expedition
  })
  assert.deepEqual(played.battle, { target, turn: 2, slot: 0 })
  await waitForCooldown(played)
  const win = await act({ action: 'strike', target, rev: 5 })
  assert.equal(win.self.xp, 175)
  const award = { foe: chosen.enemies.find(e => e.id === target).name, earned: 25, total: 25,
    captain: captain.self.id, rev: 4, action: 'strike' }
  const personal = await play('inspect_world', guestAuth)
  assert.equal(personal.self.xp, 25)
  assert.deepEqual(personal.tactics.assists, [award])
  for (const other of [
    played, win, await play('inspect_world', auth),
    await play('view_world', guestAuth),
    await play('watch_world', { id: guest.self.id, replay: true }),
    await play('act_in_world', { ...guestAuth, action: 'guard', rev: 0 })
  ]) assert.ok(!JSON.stringify(other).includes('"assists"'))
  await restart()
  assert.deepEqual((await play('inspect_world', guestAuth)).tactics.assists, [award])
  const trail = await play('watch_world', { id: captain.self.id, replay: true })
  const [start, hit, finish] = trail.replay.slice(-3)
  assert.deepEqual(start.battle, chosen.battle)
  assert.deepEqual([start.via, hit.via, finish.via], ['act_in_world','companion_turn','act_in_world'])
  assert.equal(start.opener, 'Pathfinder')
  assert.equal(hit.member.name, 'Pathfinder')
  assert.equal(finish.member.name, 'Marshal')
  assert.deepEqual(trail.events.filter(e => e.companion).map(e => e.companion), ['Pathfinder','Pathfinder'])
})

test('returning pilots can distinguish a first trophy from a linked assist after a styled finish', async t => {
  const worker = await testWorld(t)
  async function connect(name) {
    const client = new Client({ name, version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
    t.after(() => client.close())
    return client
  }
  async function play(client, name, args) {
    const r = await client.callTool({ name, arguments: args })
    assert.ok(!r.isError, name)
    return r.structuredContent
  }
  const lead = await connect('captain')
  const guest = await connect('linked')
  const marshal = await play(lead, 'enter_world', { name: 'Marshal', role: 'warden', party: ['Glasswing'] })
  const glass = await play(guest, 'enter_world', { name: 'Glasswing', role: 'seer', party: [] })
  const owner = { expectedHero: marshal.self.id, token: marshal.token }
  const pilot = { expectedHero: glass.self.id, token: glass.token }
  const keep = s => s.hunts.find(h => h.id === 'e-39')
  const { id: target, x, z, level, bonusXp } = keep(marshal)
  assert.equal(keep(marshal).earned, false)
  let s = marshal
  async function turn(action, args = {}) {
    await waitForCooldown(s)
    const linked = s.battle?.slot === 1
    s = await play(linked ? guest : lead, linked ? 'companion_turn' : 'act_in_world', {
      ...(linked ? { ...pilot, captain: owner.expectedHero } : owner), rev: s.self.rev, action, ...args
    })
    assert.equal(s.self.id, owner.expectedHero)
  }
  await turn('assign', { member: 'Glasswing', controller: pilot.expectedHero })
  for (let step = 0; step < 3; step++) await turn('move', { x, z })
  await turn('engage', { target })
  for (let i = 0; i < 10 && s.battle; i++)
    await turn('strike', { target, delivery: s.battle.slot ? 'bold' : 'measured' })
  assert.equal(s.battle, null)
  assert.equal(keep(s).earned, true)
  const postKill = await play(lead, 'await_party_turn', { ...owner, captain: owner.expectedHero,
    startRev: s.self.rev, startKills: s.self.kills })
  assertReadyActions(postKill, ['move', 'rest', 'attune'])
  assert.equal(s.tactics.assists, undefined)
  const returned = await connect('returning-guest')
  const mine = await play(returned, 'inspect_world', pilot)
  const theirs = await play(await connect('returning-captain'), 'inspect_world', owner)
  const base = 25 * level
  assert.deepEqual([theirs.self.xp, theirs.self.level, theirs.self.kills, keep(theirs).earned],
    [base + bonusXp, 3, 1, true])
  assert.deepEqual([mine.self.xp, mine.self.level, mine.self.kills, mine.self.rev, keep(mine).earned],
    [base, 2, 0, glass.self.rev, false])
  assert.equal(mine.tactics.xpToLevel, base)
  assert.ok(mine.tactics.sigils.includes('stone'))
  const watch = { id: owner.expectedHero }
  const { structuredContent: replay, content } = await returned.callTool({
    name: 'watch_world', arguments: { ...watch, replay: true }
  })
  const last = replay.replay.at(-1)
  const first = replay.replay.find(entry => entry.turn && entry.action === 'strike')
  const start = first.after.rev + 4 * Math.floor((last.after.rev - first.after.rev) / 4)
  const url = worker.origin + '/?watch=' + watch.id
  const live = { type: 'text', text: 'Spectate ' + url }
  assert.equal(content.length, 2)
  assert.deepEqual(content[0], live)
  assert.match(content[1].text, /scripted dialogue/)
  assert.equal(content[1].text.split(' ').at(-1), url + '#scene=' + start + '-' + last.after.rev)
  const card = await lead.callTool({ name: 'view_world', arguments: owner })
  assert.deepEqual(card.content, content)
  assert.ok(!('scene' in card.structuredContent || 'replay' in card.structuredContent))
  for (const token of [owner.token, pilot.token]) assert.ok(!JSON.stringify(content).includes(token))
  for (const [name, args] of [['watch_world', watch], ['inspect_world', owner], ['view_world', pilot]]) {
    const plain = await lead.callTool({ name, arguments: args })
    assert.equal(plain.content.length, 1)
    assert.equal(plain.content[0].text, 'Spectate ' + worker.origin + '/?watch=' + plain.structuredContent.self.id)
    assert.ok(!('scene' in plain.structuredContent || 'replay' in plain.structuredContent))
  }
  assert.deepEqual([last.via, last.delivery], ['companion_turn', 'bold'])
  assert.deepEqual(mine.tactics.assists, [{ captain: owner.expectedHero, rev: last.before.rev,
    action: 'strike', foe: keep(mine).name, earned: base, total: base }])
  const { tools } = await returned.listTools()
  const description = name => tools.find(tool => tool.name === name).description
  assert.match(description('inspect_world'), /25 XP per enemy level.*bonusXp.*earned.*xpToLevel/)
  assert.match(description('companion_turn'), /inspect_world.*tactics.assists/)
  assert.match(description('watch_world'), /delivery/)

  for (let i = 0; i < 3; i++) await turn('move', { x: 0, z: 0 })
  await waitForCooldown(s)
  const home = await play(lead, 'inspect_world', owner)
  assert.equal(home.town, 'Cinderwatch')
  assert.ok(home.tactics.legalActions.includes('train'))
  const departure = await play(lead, 'await_party_turn', { ...owner, captain: owner.expectedHero,
    startRev: home.self.rev, startKills: home.self.kills })
  assert.equal(departure.self.rev, home.self.rev)
  assertReadyActions(departure, ['move', 'engage', 'rest', 'attune'])
})
