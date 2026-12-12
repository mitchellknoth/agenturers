// From the checkout root: node proof/road-crossings.mjs
import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { execFileSync, spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { unstable_dev } from 'wrangler'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const browserProof = process.argv.includes('--browser')
const tmp = await mkdtemp(join(tmpdir(), 'road-crossings-'))
let worker, client, auth
async function stop() {
  try { await client?.close() } finally { await worker?.stop() }
  worker = client = undefined
}
async function boot(state) {
  worker = await unstable_dev(join(tmp, 'fixture.mjs'), {
    config: join(tmp, 'wrangler.jsonc'), local: true, persistTo: state, logLevel: 'error',
    experimental: { disableExperimentalWarning: true, disableDevRegistry: true, watch: false }
  })
  client = new Client({ name: 'road-fork', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + worker.port + '/mcp')))
}
async function call(name, args) {
  const reply = await client.callTool({ name, arguments: args })
  assert.ok(!reply.isError, reply.content[0]?.text?.slice(0, 300))
  return reply.structuredContent
}
const look = () => call('inspect_world', auth)
const watch = () => call('watch_world', { id: auth.expectedHero, replay: true })
async function play(s, action, args = {}) {
  assert.ok(s.tactics.legalActions.includes(action), action)
  const command = { ...auth, action, ...args, rev: s.self.rev, brief: true }
  const res = await call('act_in_world', command)
  assert.equal(res.self.rev, s.self.rev + 1)
  assert.equal(res.tactics?.crossings, undefined)
  if (action === 'move') assert.equal((await call('act_in_world', command)).self.rev, res.self.rev)
  return look()
}

try {
  // Only the local fixture controls time. Actions, authentication, SQLite, contact,
  // receipts and projections run in the actual Worker. No gameplay rows are seeded.
  await cp(resolve('grok'), join(tmp, 'grok'), { recursive: true,
    filter: path => !['dist', '.wrangler', 'proof'].includes(path.split('/').pop()) })
  await symlink(resolve('node_modules'), join(tmp, 'node_modules'))
  await mkdir(join(tmp, 'dist'))
  if (browserProof) await cp(resolve('grok/dist/index.html'), join(tmp,'dist/index.html'))
  else await writeFile(join(tmp, 'dist/index.html'), 'Local resource')
  const config = JSON.parse(await readFile('grok/wrangler.jsonc', 'utf8'))
  await writeFile(join(tmp, 'wrangler.jsonc'), JSON.stringify({ ...config, main: 'fixture.mjs' }))
  await writeFile(join(tmp, 'fixture.mjs'), `
    export { default } from './grok/worker.mjs'
    import { WorldRoom as Room } from './grok/world.mjs'
    export class WorldRoom extends Room {
      async fetch(req) {
        const rev = this.first('SELECT COALESCE(MAX(rev),0) AS rev FROM players').rev
        const now = Date.now
        Date.now = () => 1000000 + (rev+1)*320 + (rev>=23 ? 22000 : 0)
        try { return await super.fetch(req) } finally { Date.now = now }
      }
    }`)
  const legacyPath = join(tmp, 'grok/legacy-replay.mjs')
  await writeFile(legacyPath, execFileSync('git', ['show', 'fff102dbe4934f78fc643a107b5677792536c4d2:grok/replay.mjs']))
  const legacy = await import(pathToFileURL(legacyPath))
  const checkpoint = join(tmp, 'checkpoint')
  await boot(checkpoint)
  const entered = await call('enter_world', { name: 'Watchtower', role: 'warden', party: ['Marshal','Ironwright','Pathfinder'] })
  auth = { token: entered.token, expectedHero: entered.self.id }
  let s = await look()
  for (const [x,z,target] of [[0,0,'e-0'],[-5.6,1.5,'e-2'],[-10,-10,'e-17'],[9,-9,'e-1'],[10,-10,'e-23']]) {
    for (let i = 0; i < 6 && !s.battle && !s.enemies.some(e => e.id === target && e.inRange); i++)
      s = await play(s, 'move', { x,z })
    if (!s.battle) s = await play(s, 'engage', { target })
    assert.equal(s.battle.target, target)
    while (s.battle) s = await play(s, 'strike', { target })
    if (target === 'e-2') s = await play(s, 'attune', { sigil: 'ember' })
    if (target === 'e-1') while (!s.town) s = await play(s, 'move', { x:0,z:0 })
  }
  while (Math.hypot(s.self.x,s.self.z) > .01) s = await play(s, 'move', { x:0,z:0 })
  assert.deepEqual([s.self.rev,s.self.xp,s.self.hp], [23,125,74])
  await stop()
  for (const route of (browserProof ? ['pass','fight','default'] : ['pass','fight'])) {
    const take = route === 'fight'
    const state = join(tmp, route)
    await cp(checkpoint, state, { recursive:true })
    await boot(state)
    s = await look()
    const goal = s.hunts.find(h => h.region === 'Ashfall')
    let fork = false
    for (let i = 0; i < 14 && !s.enemies.some(e => e.id === goal.id && e.inRange); i++) {
      const hint = s.tactics.crossings?.[goal.id]
      const dx = goal.x-s.self.x, dz = goal.z-s.self.z
      const gap = Math.hypot(dx,dz), stride = Math.min(12,gap-s.tactics.reach+1)
      let browserStep = false
      let point = { x:s.self.x+dx*stride/gap, z:s.self.z+dz*stride/gap }
      if (hint) {
        const foe = s.enemies.find(e => e.id === hint.foe)
        if (foe.id === 'e-24' && hint.kind === 'contact') {
          assert.equal(s.tactics.xpToLevel,25)
          assert.equal((await watch()).tactics.crossings,undefined)
          assert.equal((await call('view_world',auth)).tactics.crossings,undefined)
          browserStep = browserProof
          fork = true
          point = take ? hint.direct : hint.alternative
        } else point = hint.alternative
        assert.ok(point)
      }
      if (browserStep) {
        const proc = spawn(process.env.PYTHON || 'python3',['proof/road-choice.py',
          'http://127.0.0.1:'+worker.port,route],{stdio:['pipe','inherit','inherit']})
        proc.stdin.end(JSON.stringify({auth,point,rev:s.self.rev}))
        await new Promise((ok,fail) => {
          proc.once('error',fail)
          proc.once('exit',code => code === 0 ? ok() : fail(Error('Browser proof failed')))
        })
        s = await look()
        if (route === 'default') break
      } else s = await play(s,'move',point)
      if (s.battle) {
        assert.ok(take)
        assert.equal(s.battle.target,'e-24')
        while (s.battle) s = await play(s,'strike',{target:'e-24'})
      }
    }
    if (route === 'default') {
      assert.ok(fork)
      assert.equal(s.battle.target,'e-24')
      console.log('Ordinary Hunt travel continued to automatic contact with Golem 25.')
      await stop()
      continue
    }
    assert.ok(fork && s.enemies.some(e => e.id === goal.id && e.inRange))
    s = await play(s,'engage',{target:goal.id,...(take && {opener:'Pathfinder'})})
    await stop()
    await boot(state)
    const w = await watch()
    const entries = w.replay.filter(e => e.after.rev > 23)
    const passes = entries.filter(e => e.pass).map(e => e.pass)
    assert.equal(entries.length, w.self.rev-23)
    for (const p of passes) assert.deepEqual(Object.keys(p).sort(), ['distance','id'])
    for (const entry of entries.filter(e => e.pass)) {
      assert.match(legacy.encounter(w.self, entry).summary, /^Travel · [0-9.]+ m$/)
    }
    if (!take) assert.ok(passes.some(e => e.id === 'e-24'))
    assert.deepEqual([w.self.rev,w.self.hp,w.self.xp,w.battle.target,w.party[w.battle.slot].name],
      [take ? 33 : 30,take ? 70 : 74,take ? 150 : 125,goal.id,take ? 'Pathfinder' : 'Watchtower'])
    console.log(JSON.stringify({route:take?'fight':'pass',actions:entries.length,hp:w.self.hp,xp:w.self.xp,
      level:w.self.level,opener:w.party[w.battle.slot].name,passes}))
    await stop()
  }
} finally {
  await stop()
  await rm(tmp, { recursive:true, force:true })
}
