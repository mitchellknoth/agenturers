// Run from the repository root with three local Git refs. All three workerd
// processes use the same temporary SQLite store, one process at a time.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { unstable_dev } from 'wrangler'

const refs = process.argv.slice(2)
assert.equal(refs.length, 3, 'Expected original, compatible and enabled local Git refs.')
const dir = await mkdtemp(join(tmpdir(), 'take-point-rollout-'))
const state = join(dir, 'state')
let worker, client, file

async function stop() {
  try { await client?.close() } finally { await worker?.stop() }
  client = worker = undefined
}
async function boot(version) {
  await stop()
  const grok = join(dir, version, 'grok')
  worker = await unstable_dev(join(grok, 'worker.mjs'), {
    config: join(grok, 'wrangler.jsonc'), local: true, persistTo: state, logLevel: 'error',
    experimental: { disableExperimentalWarning: true, disableDevRegistry: true, watch: false },
  })
  client = new Client({ name: 'local-rollback-proof', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + worker.port + '/mcp?world=v1')))
}
async function call(name, args, rejection) {
  const result = await client.callTool({ name, arguments: args })
  if (rejection) {
    assert.ok(result.isError, name + ' should reject')
    assert.match(result.content[0].text, rejection)
  } else {
    assert.ok(!result.isError, result.content[0].text)
    return result.structuredContent
  }
}
function sqlite(fn) {
  assert.ok(!worker, 'Stop workerd before opening its SQLite file')
  const db = new DatabaseSync(file)
  try { return fn(db) } finally { db.close() }
}
const auth = h => ({ expectedHero: h.self.id, token: h.token })
const look = h => call('inspect_world', auth(h))
async function cool(hero) {
  const s = await look(hero)
  await delay(s.tactics.cooldownMs + 5)
  return s
}
const turn = (s, name, rev) => {
  assert.equal(s.party[s.battle.slot].name, name)
  assert.equal(s.self.rev, rev)
}

try {
  for (const [i, version] of ['original','compatible','enabled'].entries()) {
    const sha = execFileSync('git', ['rev-parse','--verify','--end-of-options',refs[i] + '^{commit}'], { encoding: 'utf8' }).trim()
    const copy = join(dir, version)
    await mkdir(copy)
    const archive = join(dir, version + '.tar')
    execFileSync('git', ['archive', '--output=' + archive, sha, 'grok/*.mjs', 'grok/wrangler.jsonc'])
    execFileSync('tar', ['xf', archive, '-C', copy])
    await symlink(resolve('node_modules'), join(copy, 'node_modules'))
    await mkdir(join(copy, 'grok/dist'))
    await writeFile(join(copy, 'grok/dist/index.html'), 'Loopback fixture')
    console.log(version, sha)
  }

  await boot('original')
  const joinHero = (name, role, party) => call('enter_world', { name, role, party })
  const captain = await joinHero('Marshal', 'warden', ['Pathfinder','Ironwright'])
  const path = await joinHero('Pathfinder','ranger'), iron = await joinHero('Ironwright','warden')
  const ally = await joinHero('Ally','warden')
  const owner = (cmd, rejection) => call('act_in_world', { ...auth(captain), ...cmd }, rejection)
  const guest = (h, cmd, rejection) => call('companion_turn', { ...auth(h), captain: captain.self.id, ...cmd }, rejection)
  const trail = () => call('watch_world', { id: captain.self.id, replay: true })
  const target = 'e-0'
  for (const [rev, h] of [path, iron].entries()) {
    await cool(captain)
    await owner({ action: 'assign', member: h.self.name, controller: h.self.id, rev })
  }
  const plain = { action: 'engage', target, rev: 2 }
  await cool(captain)
  turn(await owner(plain), 'Marshal', 3)
  const oldReplay = (await trail()).replay
  await stop()
  const rel = (await readdir(state, { recursive: true })).find(f => f.includes('WorldRoom') && f.endsWith('.sqlite'))
  assert.ok(rel)
  file = join(state, rel)
  sqlite(db => {
    assert.ok(!db.prepare('PRAGMA table_info(parties)').all().some(c => c.name === 'openingSlot'))
    db.prepare('UPDATE players SET level=4,xp=150 WHERE id=?').run(captain.self.id)
  })

  await boot('compatible')
  turn(await owner(plain), 'Marshal', 3)
  assert.deepEqual((await trail()).replay, oldReplay)
  await cool(captain)
  await owner({ action: 'flee', rev: 3 })
  const baseline = { captain: captain.self.id, startRev: 4, startKills: 0 }
  const wait = h => call('await_party_turn', { ...auth(h), ...baseline, waitMs: 1 })
  const field = await wait(captain)
  assert.equal(field.status, 'ready')
  const chosen = { action: 'engage', target, rev: 4, opener: 'Pathfinder', expedition: field.expedition }
  await cool(captain)
  await owner(chosen, /disabled/i)
  assert.equal((await look(captain)).self.rev, 4)
  await boot('enabled')
  turn(await owner(chosen), 'Pathfinder', 5)
  const ready = await wait(path)
  assert.equal(ready.status, 'ready')
  const hit = { action: 'strike', target, rev: 5, expedition: ready.expedition }
  await cool(captain)
  turn(await guest(path, hit), 'Ironwright', 6)
  const enabledReplay = (await trail()).replay
  assert.deepEqual(enabledReplay.at(-2).battle, { target, slot: 1, turn: 1 })
  assert.equal(enabledReplay.at(-1).member.name, 'Pathfinder')

  await boot('compatible')
  turn(await owner(chosen), 'Ironwright', 6)
  turn(await guest(path, hit), 'Ironwright', 6)
  await owner({ ...chosen, opener: 'Ironwright' }, /revision conflict/i)
  const { opener, ...withoutOpener } = chosen
  await owner(withoutOpener, /revision conflict/i)
  await owner({ ...chosen, expedition: undefined }, /revision conflict/i)
  await owner({ ...chosen, expectedHero: undefined }, /expectedHero/i)
  await owner({ ...chosen, expectedHero: iron.self.id }, /different hero/i)
  assert.deepEqual((await trail()).replay, enabledReplay)
  const ir = await wait(iron)
  assert.equal(ir.status,'ready')
  assert.equal((await wait(path)).status,'waiting')
  const guard = { action: 'guard', rev: 6, expedition: ir.expedition }
  await cool(captain)
  await guest(path, guard, /assigned battle slot/i)
  await owner(guard, /assigned companion/i)
  turn(await guest(iron, guard), 'Marshal', 7)
  const watched = await trail()
  assert.equal(watched.replay.at(-1).member.name, 'Ironwright')
  assert.deepEqual(watched.events.filter(e => e.companion).map(e => e.companion), ['Pathfinder','Pathfinder','Ironwright','Ironwright'])
  assert.equal(watched.tactics.controllers, undefined)
  await call('act_in_world', { ...auth(ally), action:'strike', target, rev:0 })
  const afterAlly = await look(captain)
  assert.equal(afterAlly.battle, null)
  assert.deepEqual([afterAlly.self.rev,afterAlly.self.kills,afterAlly.self.xp], [7,1,175])
  for (const h of [path,iron]) assert.equal((await look(h)).self.xp,25)
  assert.deepEqual(afterAlly.tactics.controllers, { Pathfinder:path.self.id, Ironwright:iron.self.id })
  await stop()
  const audit = db => ({
    receipts: db.prepare('SELECT rev,body FROM receipts WHERE player=? ORDER BY rev').all(captain.self.id),
    events: db.prepare('SELECT * FROM events ORDER BY id').all(),
    grants: db.prepare('SELECT * FROM controllers WHERE captain=? ORDER BY granted').all(captain.self.id),
  })
  const saved = sqlite(db => {
    const row = db.prepare('SELECT p.openingSlot, p.life, e.life AS current FROM parties p JOIN enemies e ON p.target=e.id WHERE player=?').get(captain.self.id)
    assert.equal(row.openingSlot, 1)
    assert.notEqual(row.life, row.current)
    return audit(db)
  })

  await boot('enabled')
  const resumed = await owner(chosen)
  assert.equal(resumed.battle, null)
  assert.equal(resumed.self.rev, 7)
  assert.equal((await guest(iron, guard)).self.rev, 7)
  assert.deepEqual((await trail()).replay, watched.replay)
  await stop()
  sqlite(db => {
    assert.deepEqual(audit(db), saved)
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  })
  await boot('enabled')
  const foe = (await look(captain)).enemies.find(e => e.id === target)
  assert.ok(foe.respawnMs <= 20000)
  await delay(foe.respawnMs + 5)
  turn(await owner({ action:'engage', target, rev:7 }), 'Marshal', 8)
  console.log('Passed: saved grants, actual linked turns and XP, receipts, event and replay history, stale life and ordinary respawn opening.')
} finally {
  try { await stop() } finally { await rm(dir, { recursive: true, force: true }) }
}
