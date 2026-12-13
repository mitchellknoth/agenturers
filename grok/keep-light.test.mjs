// Default CI rehearses both gate settings on disposable loopback workerd.
// KEEP_LIGHT_LEGACY=decee41 adds the pre-reader version before and after use.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startNativeWorker } from '../proof/native-worker.mjs'
import { actSchema } from './world.mjs'

const initial = { choice: 'leave', generation: 'initial' }
const leave = { action: 'keep_light', rev: 0, light: initial }

test('a light is a strict standalone action', () => {
  assert.ok(actSchema.safeParse(leave).success)
  for (const extra of [
    { light: undefined },
    { light: { ...initial, choice: 'open' } },
    { light: { ...initial, generation: 'changed' } },
    { light: { ...initial, name: 'Marshal' } },
    { action: 'rest' },
    { target: 'e-39' },
    { sigil: 'stone' },
    { party: [] },
    { member: 'Marshal' },
    { opener: 'Glasswing' },
    { watchfire: 'flare' },
  ])
    assert.equal(actSchema.safeParse({ ...leave, ...extra }).success, false)
})

async function versions(dir) {
  await symlink(resolve('node_modules'), join(dir, 'node_modules'))
  const versions = {}
  for (const version of ['closed', 'enabled', 'legacy']) {
    const path = join(dir, version)
    const legacy = process.env.KEEP_LIGHT_LEGACY
    if (version === 'legacy' && !legacy) continue
    await mkdir(path)
    if (version === 'legacy') {
      const sha = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', legacy + '^{commit}'], {
        encoding: 'utf8',
      }).trim()
      const tar = join(dir, 'old.tar')
      execFileSync('git', ['archive', '--output=' + tar, sha, 'grok/*.mjs', 'grok/wrangler.jsonc'])
      execFileSync('tar', ['xf', tar, '-C', path, '--strip-components=1'])
    } else {
      for (const file of await readdir('grok')) {
        if (file === 'wrangler.jsonc' || file.endsWith('.mjs'))
          await copyFile(join('grok', file), join(path, file))
      }
      const gate = join(path, 'keep-light.mjs')
      const source = await readFile(gate, 'utf8')
      assert.match(source, /export const keepLightOpen = (false|true)/)
      await writeFile(
        gate,
        source.replace(
          /export const keepLightOpen = (false|true)/,
          'export const keepLightOpen = ' + (version === 'enabled'),
        ),
      )
    }
    await mkdir(join(path, 'dist'))
    versions[version] = join(path, 'wrangler.jsonc')
  }
  return versions
}

test('Two Lights is atomic, private and resumable across a closed-reader rollback', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'two-lights-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const { legacy, closed, enabled } = await versions(dir)
  const worker = await startNativeWorker(t, undefined, legacy ?? closed)
  let client
  async function connect(config) {
    await client?.close()
    if (config) await worker.restart({ config })
    client = new Client({ name: 'two-lights', version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  }
  t.after(() => client?.close())
  await connect()
  const call = (name, args) => client.callTool({ name, arguments: args })
  async function play(name, args) {
    const r = await call(name, args)
    assert.ok(!r.isError, r.content[0]?.text)
    return r.structuredContent
  }
  const joinHero = async (name, role = 'warden', party = []) => {
    const h = await play('enter_world', { name, role, party })
    return { token: h.token, expectedHero: h.self.id }
  }
  const look = (h) => play('inspect_world', h)
  const watch = (h) => play('watch_world', { id: h.expectedHero, replay: true })
  const act = (h, cmd) => play('act_in_world', { ...h, ...cmd })
  const denied = async (h, cmd) => {
    const r = await call('act_in_world', { ...h, ...cmd })
    assert.ok(r.isError)
    assert.doesNotMatch(r.content[0].text, /REPLAN/)
  }
  const review = async (h) => {
    const s = await look(h)
    assert.ok(s.tactics.legalActions.includes('keep_light'))
    return { action: 'keep_light', rev: s.self.rev, light: s.tactics.keepLight.offer }
  }
  const result = async (h) => (await look(h)).tactics.keepLight.result
  const a = await joinHero('Marshal', 'warden', ['Glasswing'])
  const guest = await joinHero('Glasswing', 'seer')
  const contenders = await Promise.all(['A', 'B', 'C', 'D', 'E', 'F'].map((n) => joinHero(n)))
  const [b, c, d, e, f, g] = contenders
  const dead = await joinHero('Down')
  const away = await joinHero('Away')
  const busy = await joinHero('Busy')
  const cooling = await joinHero('Cooling')
  const unavailable = [dead, away, busy, cooling]
  const assign = { action: 'assign', member: 'Glasswing', controller: guest.expectedHero, rev: 0 }
  const assigned = await act(a, assign)
  const baseline = { captain: a.expectedHero, startRev: 1, startKills: 0 }
  const request = { ...leave, rev: 1 }
  const publicOnly = (s) => {
    assert.equal(s.tactics.keepLight, undefined)
    for (const list of [s.actions, s.tactics.afterCooldown, s.tactics.legalActions])
      assert.ok(!list.includes('keep_light'))
    assert.deepEqual(Object.keys(s.keepLight).sort(), ['generation', 'state'])
    assert.ok(s.players.every((p) => !('keepLight' in p)))
  }
  await denied(a, request)
  // Model returning veterans. The old database already contains their trophies.
  await worker.stop()
  const state = worker.stateDirectory
  const dbFile = join(
    state,
    (await readdir(state, { recursive: true })).find((p) => p.endsWith('.sqlite') && p.includes('WorldRoom')),
  )
  const db = new DatabaseSync(dbFile)
  try {
    for (const h of [a, ...contenders, ...unavailable])
      db.prepare("INSERT INTO trophies VALUES(?,'e-39')").run(h.expectedHero)
    if (legacy)
      assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='keep_lights'").get(), undefined)
    db.exec('UPDATE players SET ready=0')
    db.prepare('UPDATE players SET hp=0 WHERE id=?').run(dead.expectedHero)
    db.prepare('UPDATE players SET x=40,z=32 WHERE id=?').run(away.expectedHero)
    db.prepare("UPDATE parties SET target='e-0',life=0,turn=1 WHERE player=?").run(busy.expectedHero)
    db.prepare('UPDATE players SET ready=? WHERE id=?').run(Date.now() + 60000, cooling.expectedHero)
  } finally {
    db.close()
  }
  await connect(closed)
  assert.deepEqual((await look(a)).tactics.keepLight, { result: null, offer: null })
  await denied(a, request)
  await connect(enabled)
  const before = await look(a)
  assert.deepEqual(await review(a), request)
  assert.equal((await look(guest)).tactics.keepLight.offer, null)
  await denied(guest, leave)
  for (const h of unavailable) {
    const prior = await look(h)
    assert.equal(prior.tactics.keepLight.offer, null)
    await denied(h, leave)
    assert.deepEqual((await look(h)).self, prior.self)
  }
  const browser = (op, body, pin) =>
    fetch(worker.origin + '/world/' + op, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer ' + a.token,
        ...(pin && { 'x-expected-hero': pin }),
      },
      body: JSON.stringify(body),
    })
  const inspected = await (await browser('look', {}, a.expectedHero)).json()
  assert.deepEqual(inspected.tactics.keepLight, before.tactics.keepLight)
  assert.equal((await browser('act', request)).status, 400)
  assert.equal((await browser('act', request, guest.expectedHero)).status, 409)
  await denied(a, { ...request, expectedHero: guest.expectedHero })
  await denied(a, { ...request, expectedHero: undefined })
  await denied(a, { ...request, expedition: { startRev: 1, startKills: 0, battleTarget: null } })
  await denied(a, { ...request, rev: 0 })
  assert.ok((await call('companion_turn', { ...guest, ...request, captain: a.expectedHero })).isError)
  publicOnly(await play('view_world', a))
  publicOnly(await watch(a))
  const staleLeave = await review(f)
  // Exactly one pending call per guest. Whichever loses confirms subscription.
  async function subscribed(startRev) {
    const wait = () => call('await_party_turn', { ...guest, ...baseline, startRev, waitMs: 5000 })
    const pair = [wait(), wait()]
    const duplicate = await Promise.race(pair)
    assert.ok(duplicate.isError && duplicate.content[0].text.includes('429'))
    return async () => (await Promise.all(pair)).find((r) => r !== duplicate)
  }
  const waiting = await subscribed(1)
  const placement = await browser('act', request, a.expectedHero)
  assert.equal(placement.status, 200)
  const opened = await placement.json()
  assert.deepEqual(opened.self, { ...before.self, rev: 2 })
  assert.equal(opened.keepLight.state, 'waiting')
  assert.equal(opened.tactics.keepLight, undefined)
  const ended = (await waiting()).structuredContent
  publicOnly(ended)
  assert.deepEqual([ended.status, ended.reason], ['finished', 'light_changed'])
  assert.equal(await result(a), 'waiting')
  const wrong = { ...request, rev: 2, light: { choice: 'answer', generation: opened.keepLight.generation } }
  const staleAnswer = await review(f)
  await denied(f, { ...staleAnswer, light: { ...staleAnswer.light, choice: 'leave' } })
  await worker.stop()
  const quiet = new DatabaseSync(dbFile)
  try {
    quiet.exec('UPDATE players SET seen=seen-600000')
  } finally {
    quiet.close()
  }
  await connect(closed)
  const stranger = await joinHero('New traveler')
  const town = await look(stranger)
  assert.deepEqual(town.players, [])
  assert.deepEqual(town.keepLight, opened.keepLight)
  assert.equal(town.hunts.find((h) => h.id === 'e-39').contributors, 0)
  assert.equal(await result(a), 'waiting')
  assert.deepEqual((await act(a, request)).self, opened.self)
  await denied(f, staleAnswer)
  const old = { startRev: 1, startKills: 0, battleTarget: null }
  await denied(a, { action: 'rest', rev: 2, expedition: old })
  assert.equal((await play('await_party_turn', { ...a, ...baseline })).reason, 'light_changed')
  if (legacy) {
    await connect(legacy)
    assert.equal((await look(a)).keepLight, undefined)
    await denied(f, staleAnswer)
    assert.equal((await watch(a)).replay.length, 1)
    await act(g, { action: 'rest', rev: 0 })
  }
  await connect(enabled)
  await denied(a, wrong)
  await denied(a, { ...request, light: staleAnswer.light })
  assert.equal((await look(a)).tactics.keepLight.offer, null)
  const race = async (pair) => {
    const prior = await Promise.all(pair.map(look))
    const commands = await Promise.all(pair.map(review))
    const replies = await Promise.all(pair.map((h, i) => call('act_in_world', { ...h, ...commands[i] })))
    assert.equal(replies.filter((r) => r.isError).length, 1)
    const i = replies.findIndex((r) => !r.isError)
    assert.match(replies[1 - i].content[0].text, /^409 Light unavailable or changed/)
    assert.deepEqual(replies[i].structuredContent.self, { ...prior[i].self, rev: prior[i].self.rev + 1 })
    const loser = await look(pair[1 - i])
    assert.deepEqual(loser.self, prior[1 - i].self)
    assert.equal(loser.tactics.cooldownMs, 0)
    return pair[i]
  }
  const otherRun = await subscribed(2)
  const answered = await race([b, c])
  // Pairing must not finish the opener's later expedition. Its guest is
  // still subscribed, and the captain can still play the reviewed turn.
  const duplicate = await call('await_party_turn', { ...guest, ...baseline, startRev: 2, waitMs: 1 })
  assert.ok(duplicate.isError && duplicate.content[0].text.includes('429'))
  const received = await look(a)
  assert.equal(received.keepLight.state, 'paired')
  assert.deepEqual(received.self, opened.self)
  assert.equal(received.tactics.keepLight.result, 'received')
  assert.equal(await result(answered), 'answered')
  assert.deepEqual(received.tactics.controllers, assigned.tactics.controllers)
  assert.equal((await play('await_party_turn', { ...a, ...baseline, startRev: 2 })).status, 'ready')
  publicOnly(await play('view_world', a))
  publicOnly(await watch(answered))
  await denied(f, staleLeave)
  const active = { ...old, startRev: 2 }
  const resting = await act(a, { rev: 2, action: 'rest', expedition: active })
  assert.equal(resting.self.rev, 3)
  await delay(resting.tactics.cooldownMs + 10)
  const unlinked = await act(a, { ...assign, controller: null, rev: 3, brief: true })
  const revoked = await otherRun()
  assert.ok(revoked.isError && revoked.content[0].text.includes('403'))
  assert.equal(unlinked.keepLight, undefined)
  assert.equal(unlinked.tactics.keepLight, undefined)
  assert.equal(await result(a), 'received')
  assert.deepEqual((await look(a)).tactics.controllers, {})
  const oldPair = await review(g)
  const next = await race([d, e])
  assert.equal(await result(next), 'waiting')
  await denied(f, staleAnswer)
  const second = await review(f)
  assert.notEqual(second.light.generation, staleAnswer.light.generation)
  const paired = await act(f, second)
  assert.equal(paired.keepLight.state, 'paired')
  assert.notEqual(paired.keepLight.generation, oldPair.light.generation)
  await denied(g, oldPair)
  assert.equal((await look(g)).self.rev, oldPair.rev)
  await connect(closed)
  assert.equal(await result(next), 'received')
  assert.equal(await result(answered), 'answered')
  assert.equal(await result(a), 'received')
  assert.equal(await result(f), 'answered')
  assert.deepEqual((await act(a, request)).self, unlinked.self)
  await connect(enabled)
  const retry = await act(a, request)
  assert.equal(retry.keepLight.state, 'paired')
  assert.equal(retry.self.rev, 4)
  const trail = await watch(a)
  publicOnly(trail)
  assert.deepEqual(
    trail.replay.map((r) => r.action),
    ['assign', 'rest', 'assign'],
  )
  assert.equal(
    trail.events.some((e) => e.action === 'keep_light'),
    false,
  )
})

if (process.env.KEEP_LIGHT_PARTY === '1') {
  test('four separate clients earn one Keep trophy and three assist records', async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'two-lights-party-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const { enabled } = await versions(dir)
    const worker = await startNativeWorker(t, undefined, enabled)
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['grok/dispatch-proof.mjs', '--concurrent', '--two-lights'],
      { env: { ...process.env, WORLD_URL: worker.origin } },
    )
    assert.match(stdout, /One trophy and three guest assists/)
    t.diagnostic(stdout.trim().split('\n').slice(-2).join(' '))
  })
}
