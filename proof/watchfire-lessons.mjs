// node proof/watchfire-lessons.mjs — all credentials, Workers and SQLite files are disposable.
// No database edits. Four independent clients start at level one on the closed reader.
import { pilots } from '../grok/pilots.mjs'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { unstable_dev } from 'wrangler'

const dir = await mkdtemp(join(tmpdir(), 'watchfire-'))
const state = join(dir, 'state'),
  current = resolve('grok'),
  old = join(dir, 'grok')
const group = pilots.slice(0, 4)
let worker,
  clients = []
async function stop() {
  await Promise.allSettled(clients.map((c) => c.close()))
  clients = []
  await worker?.stop()
  worker = null
}
async function boot(source) {
  await stop()
  worker = await unstable_dev(join(source, 'worker.mjs'), {
    config: join(source, 'wrangler.jsonc'),
    local: true,
    persistTo: state,
    logLevel: 'error',
    experimental: { watch: false, disableDevRegistry: true, disableExperimentalWarning: true },
  })
  for (const { name } of group) {
    const client = new Client({ name, version: '1' })
    await client.connect(
      new StreamableHTTPClientTransport(
        new URL('http://127.0.0.1:' + worker.port + '/mcp?world=v1'),
      ),
    )
    clients.push(client)
  }
}
async function call(i, name, args, reject = false) {
  const result = await clients[i].callTool({ name, arguments: args })
  if (reject) {
    assert.ok(result.isError, name + ' should reject')
    if (reject instanceof RegExp) assert.match(result.content[0].text, reject)
    return
  }
  assert.ok(!result.isError, result.content[0].text)
  return result.structuredContent
}
const auth = []
const look = (i) => call(i, 'inspect_world', auth[i])
const captain = () => auth[0].expectedHero
const watch = () => call(1, 'watch_world', { id: captain(), replay: true })
const act = (i, cmd, reject) => call(i, 'act_in_world', { ...auth[i], ...cmd }, reject)
const party = (fn) => Promise.all(group.map((member, i) => fn(i, member)))
async function ready(i) {
  const view = await look(i)
  if (!view.tactics.cooldownMs) return view
  await delay(view.tactics.cooldownMs + 15)
  return look(i)
}
async function play(i, action, extra = {}) {
  const s = await ready(i)
  assert.ok(s.tactics.legalActions.includes(action), group[i].name + ' cannot ' + action)
  const next = await act(i, { action, rev: s.self.rev, ...extra })
  assert.equal(next.self.rev, s.self.rev + 1)
  return next
}
const walk = (i, x, z) => play(i, 'move', { x, z })
const wait = (i, baseline) => call(i, 'await_party_turn', { ...auth[i], ...baseline, waitMs: 50 })
const training = []
// Optional packaged-client capture. The viewer only gets a public ID. Its
// paused playback clock is independent of the Worker's Mark deadline.
const record = process.env.WATCHFIRE_VIEW
let viewer, done
async function observe() {
  viewer = spawn(
    'uv',
    ['run', '--with', 'playwright', 'python', '-u', 'proof/watchfire-viewer.py'],
    {
      env: {
        ...process.env,
        WORLD_URL: 'http://127.0.0.1:' + worker.port,
        WATCHFIRE_CAPTAIN: captain(),
      },
      stdio: ['pipe', 'pipe', 'inherit'],
    },
  )
  const started = new Promise((resolve) => viewer.stdout.once('data', resolve))
  done = new Promise((resolve, reject) => {
    viewer.once('exit', resolve)
    viewer.once('error', reject)
  })
  viewer.stdout.pipe(process.stdout)
  assert.ok((await Promise.race([started, done]))?.toString().includes('READY'))
}
const foe = (s) => s.enemies.find((e) => e.id === s.battle.target)
try {
  const tar = join(dir, 'base.tar')
  execFileSync('git', [
    'archive',
    '--output=' + tar,
    '18488db2cd22be92123e72fae4b6f5d4743c4e5c',
    'grok/*.mjs',
    'grok/wrangler.jsonc',
  ])
  execFileSync('tar', ['xf', tar, '-C', dir])
  await symlink(resolve('node_modules'), join(dir, 'node_modules'))
  await mkdir(join(old, 'dist'))
  await writeFile(join(old, 'dist/index.html'), 'Local resource')
  await boot(old)
  // Four independent adventurers tag the same life. Everyone receives
  // direct credit even though the killing blow belongs to just one player.
  await party(async (i, { name, role }) => {
    const start = await call(i, 'enter_world', { name, role, party: [] })
    auth[i] = { token: start.token, expectedHero: start.self.id }
    assert.equal(start.self.level, 1)
    for (let step = 0; step < 3; step++) await walk(i, 0, -36)
    await play(i, 'engage', { target: 'e-39' })
  })
  assert.equal(new Set(auth.map((a) => a.expectedHero)).size, 4)
  await party((i) => play(i, 'strike', { target: 'e-39' }))
  assert.equal((await look(0)).hunts.find((h) => h.id === 'e-39').contributors, 4)
  for (let i = 0; i < 4 && (await look(i)).battle; i++) await play(i, 'strike', { target: 'e-39' })
  await party(async (i) => {
    const s = await look(i)
    assert.deepEqual([s.self.xp, s.self.level, s.self.kills, s.battle], [100, 3, 1, null])
    for (let step = 0; step < 3; step++) await walk(i, 0, 0)
    const home = await ready(i)
    assert.equal(home.town, 'Cinderwatch')
    assert.equal(home.tactics.watchfire, undefined)
    training[i] = {
      action: 'train',
      watchfire: group[i].role === 'warden' ? 'shelter' : 'flare',
      rev: home.self.rev,
    }
    await act(i, training[i], /409/)
  })
  await boot(current)
  await party(async (i) => {
    const s = await ready(i)
    assert.deepEqual(s.tactics.watchfire, {
      kind: null,
      learnedRev: null,
      canTrain: true,
      formation: {},
    })
    const cmd = training[i]
    const results = await Promise.all([act(i, cmd), act(i, { ...cmd, brief: true })])
    assert.ok(
      results.every((v) => v.self.rev === cmd.rev + 1 && !v.tactics.watchfire && v.self.xp === 100),
    )
    assert.equal((await call(i, 'view_world', auth[i])).tactics.watchfire, undefined)
    const publicView = await call(i, 'watch_world', { id: auth[i].expectedHero, replay: true })
    assert.doesNotMatch(JSON.stringify(publicView), /watchfire|learnedRev|shelter|flare/i)
    assert.equal(publicView.replay.filter((e) => e.action === 'train').length, 1)
  })
  // Rollback preserves both decisions and receipts, but does not allow new learning.
  await boot(old)
  await party(async (i) => {
    const s = await ready(i)
    assert.deepEqual(s.tactics.watchfire, {
      kind: training[i].watchfire,
      learnedRev: training[i].rev + 1,
      canTrain: false,
      formation: {},
    })
    assert.equal((await act(i, training[i])).self.rev, s.self.rev)
    await act(
      i,
      { action: 'train', rev: s.self.rev, watchfire: i < 2 ? 'flare' : 'shelter' },
      /409/,
    )
  })
  await play(0, 'party', { party: group.slice(1).map((p) => p.name) })
  for (let i = 1; i < 4; i++)
    await play(0, 'assign', { member: group[i].name, controller: auth[i].expectedHero })
  await play(0, 'attune', { sigil: 'stone' })
  for (let i = 0; i < 4; i++) {
    const { hp, maxHp } = (await look(0)).self
    if (hp === maxHp) break
    await play(0, 'rest')
  }
  if (record) await boot(current)
  const baseline = { captain: captain(), startRev: (await look(0)).self.rev, startKills: 1 }
  const signals = []
  const moves = new Map()
  let prior
  // The default run exercises a live upgrade mid-battle. Browser runs stay
  // on the candidate throughout this hunt to keep the same loopback URL.
  for (let step = 0; step < 24; step++) {
    const visible = await watch()
    if (visible.self.kills === 2) break
    const i = visible.battle?.slot ?? 0
    const s = await wait(i, baseline)
    assert.equal(s.status, 'ready')
    assert.equal(s.self.rev, baseline.startRev + step)
    assert.equal(s.tactics.watchfire, undefined)
    assert.equal(s.party[i].name, group[i].name)
    await delay(s.tactics.cooldownMs + 15)
    const args = { ...auth[i], rev: s.self.rev, expedition: s.expedition }
    if (i) args.captain = captain()
    if (!s.battle) {
      const guardian = s.enemies.find((e) => e.id === 'e-40' && e.inRange)
      if (guardian) {
        const forecast = (await look(0)).tactics.watchfire.formation[guardian.id]
        assert.deepEqual(forecast, { turn: 3, openers: [] })
        Object.assign(args, { action: 'engage', target: guardian.id })
      } else Object.assign(args, { action: 'move', x: -48, z: -4 })
    } else {
      const enemy = foe(s)
      assert.equal(enemy.id, 'e-40')
      const { guardBasis, strikeDamage } = enemy.forecast
      if (guardBasis && enemy.hp > strikeDamage) {
        const { kind, learnedRev } = (await look(i)).tactics.watchfire
        Object.assign(args, { action: 'guard', signal: { ...guardBasis, kind, learnedRev } })
        signals.push([s.battle.turn, group[i].name, kind])
      } else Object.assign(args, { action: 'strike', target: enemy.id })
    }
    const tool = i ? 'companion_turn' : 'act_in_world'
    if (record && s.battle?.turn === 3) await observe()
    const result = await call(i, tool, args)
    if (i) moves.set(i, { captain: args.captain, rev: args.rev, action: args.action })
    assert.equal(result.tactics.assists, undefined)
    if (record && s.battle?.turn === 6) {
      viewer.stdin.end('STEP\n')
      assert.equal(await done, 0)
      // Recording hundreds of frames can straddle the eight-second Mark.
      // Resume from an unambiguous post-expiry inspection.
      const remaining = foe(await watch()).markedMs
      if (remaining) await delay(remaining + 25)
    }
    assert.equal(result.self.rev, s.self.rev + 1)
    if (args.signal) {
      const replay = (await watch()).replay.at(-1)
      assert.equal(replay.response.damage, args.signal.cost)
      assert.equal(replay.signal, args.signal.kind)
      if (args.signal.kind === 'flare') assert.ok(foe(result).markedMs > 0)
      else assert.equal(result.battle.setup, 'cover')
      if (!prior) {
        prior = { i, tool, args }
        if (!record) await boot(current)
        const retry = await call(i, tool, args)
        assert.equal(retry.self.rev, result.self.rev)
        assert.ok(foe(retry).markedMs > 0)
      }
    }
  }
  assert.deepEqual(signals.slice(0, 3), [
    [3, 'Pathfinder', 'flare'],
    [6, 'Ironwright', 'shelter'],
    [9, 'Marshal', 'shelter'],
  ])
  const finish = await watch()
  assert.equal(finish.self.kills, 2)
  assert.equal(finish.battle, null)
  assert.equal(finish.replay.filter((e) => e.signal).length, signals.length)
  assert.doesNotMatch(JSON.stringify(finish), /learnedRev|watchfire|binding|token|assists/i)
  assert.equal((await call(prior.i, prior.tool, prior.args)).self.rev, finish.self.rev)
  const totals = await party(async (i) => {
    const s = await look(i)
    assert.equal(s.tactics.watchfire.kind, training[i].watchfire)
    assert.equal(s.tactics.watchfire.learnedRev, training[i].rev + 1)
    assert.equal(s.self.xp, i ? 175 : 240)
    assert.equal(s.self.level, i ? 4 : 5)
    const paid = i ? [{ foe: 'Mire Lantern', earned: 75, total: 175, ...moves.get(i) }] : undefined
    assert.deepEqual(s.tactics.assists, paid)
    assert.equal((await call(i, 'view_world', auth[i])).tactics.assists, undefined)
    return [s.self.name, s.self.level, s.self.xp]
  })
  console.log(
    JSON.stringify({ direct: '4 × Ivory Castellan', shared: 'Mire Lantern', signals, totals }),
  )
} finally {
  if (viewer && viewer.exitCode === null) viewer.kill()
  await stop()
  await rm(dir, { recursive: true, force: true })
}
