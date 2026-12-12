// Reuse one disposable native SQLite namespace through the release sequence.
// Pass local original, compatible and enabled Git refs, in that order.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, rm, mkdir, symlink, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { unstable_dev } from 'wrangler'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const refs = process.argv.slice(2)
assert.equal(refs.length,3)
const dir = await mkdtemp(join(tmpdir(),'rune-rollout-'))
const state = join(dir,'state')
let worker, client, origin
async function stop() {
  try { await client?.close() } finally { await worker?.stop() }
  worker = client = undefined
}
async function boot(i) {
  await stop()
  const base = join(dir,String(i),'grok')
  worker = await unstable_dev(join(base,'worker.mjs'), {config:join(base,'wrangler.jsonc'), local:true,
    persistTo:state,logLevel:'error',experimental:{disableExperimentalWarning:true, disableDevRegistry:true,watch:false}})
  origin = 'http://127.0.0.1:' + worker.port
  client = new Client({name:'rune-rehearsal',version:'1'})
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp',origin)))
}
async function tool(name,args,error) {
  const r = await client.callTool({name,arguments:args})
  if (error) {
    assert.ok(r.isError)
    assert.match(r.content[0].text,error)
  } else {
    assert.ok(!r.isError,r.content[0].text)
    return r.structuredContent
  }
}
const pin = hero => ({token:hero.token,expectedHero:hero.self.id})
const look = hero => tool('inspect_world',pin(hero))
const watch = hero => tool('watch_world',{id:hero.self.id,replay:true})
async function cool(hero) { await delay((await look(hero)).tactics.cooldownMs + 5) }
async function capture(scene, identity) {
  if (!process.env.RUNE_CAPTURE_PYTHON) return
  const {spawn} = await import('node:child_process')
  const proc = spawn(process.env.RUNE_CAPTURE_PYTHON,['proof/rune-captures.py',origin,scene],{stdio:['pipe','inherit','inherit']})
  proc.stdin.end(identity)
  assert.equal(await new Promise(resolve=>proc.on('close',resolve)),0)
}
try {
  for (const [i,ref] of refs.entries()) {
    const path = join(dir,String(i))
    await mkdir(path)
    const sha = execFileSync('git',['rev-parse','--verify','--end-of-options',ref+'^{commit}'],{encoding:'utf8'}).trim()
    const tar = path+'.tar'
    execFileSync('git',['archive','--output='+tar,sha,'grok/*.mjs','grok/wrangler.jsonc'])
    execFileSync('tar',['xf',tar,'-C',path])
    await symlink(resolve('node_modules'),join(path,'node_modules'))
    await mkdir(join(path,'grok/dist'))
    await copyFile('grok/dist/index.html',join(path,'grok/dist/index.html'))
  }
  const {counterWarning: oldWarning} = await import(pathToFileURL(join(dir,'0','grok/forecast.mjs')))
  await boot(0)
  const cap = await tool('enter_world',{name:'Marshal',role:'warden',party:['Runekeeper']})
  const guest = await tool('enter_world',{name:'Runekeeper',role:'seer',party:[]})
  const owner = (cmd,err) => tool('act_in_world',{...pin(cap),...cmd},err)
  await owner({rev:0,action:'assign',member:'Runekeeper',controller:guest.self.id})
  await stop()
  const rel = (await readdir(state,{recursive:true})).find(f=>f.includes('WorldRoom') && f.endsWith('.sqlite'))
  const db = new DatabaseSync(join(state,rel))
  try {
    db.prepare('UPDATE players SET level=7,xp=300 WHERE id=?').run(cap.self.id)
    assert.ok(!db.prepare('PRAGMA table_info(parties)').all().some(c=>c.name==='runekeeper'))
  } finally { db.close() }
  const train = {action:'train',member:'Runekeeper',skill:'dawn',rev:1}
  await boot(1)
  await owner(train,/open training/)
  await boot(2)
  const taught = await owner(train)
  assert.equal(taught.tactics.controllers.Runekeeper,guest.self.id)
  const target = 'e-0'
  await cool(cap)
  await owner({action:'engage',opener:'Runekeeper',rev:2,target})
  const wait = () => tool('await_party_turn',{...pin(guest),captain:cap.self.id,startRev:2,startKills:0,waitMs:1})
  const seen = await wait()
  const enemy = seen.enemies.find(e=>e.id===seen.battle.target)
  assert.equal(enemy.hp,18)
  assert.equal(enemy.forecast.markDamage,enemy.hp)
  assert.ok(enemy.forecast.strikeDamage < enemy.hp)
  assert.match(oldWarning(enemy,seen.self.hp,seen.tactics.guarding).text,/Mark finishes/)
  assert.equal(seen.tactics.training,undefined)
  await boot(1)
  await owner(train) // exact accepted retry still works below the initiation gate
  await owner({...train,skill:'dusk'},/conflict/)
  const refreshed = await wait()
  assert.deepEqual(refreshed.enemies.find(e=>e.id===target).forecast,enemy.forecast)
  const cmd = {...pin(guest),captain:cap.self.id,rev:refreshed.self.rev,target:refreshed.battle.target,
    action:enemy.forecast.markDamage > enemy.forecast.strikeDamage ? 'mark':'strike',expedition:refreshed.expedition}
  const played = await tool('companion_turn',cmd)
  assert.equal(played.lastPartyRune.amount,6)
  assert.equal(played.self.kills,1)
  assert.equal(played.self.hp,cap.self.hp)
  await boot(2)
  await tool('companion_turn',cmd)
  assert.equal((await watch(cap)).replay.filter(e=>e.rune).length,1)
  assert.deepEqual((await look(guest)).tactics.lastRune,{skill:'dawn',amount:6})
  assert.equal((await tool('view_world',pin(guest))).tactics.lastRune,undefined)
  assert.equal((await watch(guest)).lastPartyRune,undefined)
  assert.equal((await look(cap)).tactics.lastRune,undefined)
  assert.equal((await look(guest)).self.xp,25)
  assert.equal((await look(guest)).self.rev,0)
  await capture('training', cap.token)
  await cool(cap)
  if (process.env.RUNE_EXPEDITION_PYTHON) {
    const {spawn} = await import('node:child_process')
    const proc = spawn(process.env.RUNE_EXPEDITION_PYTHON,['proof/rune-expedition.py',origin],{stdio:['pipe','inherit','inherit']})
    proc.stdin.end(JSON.stringify([cap.self.id,cap.token]))
    assert.equal(await new Promise(resolve=>proc.on('close',resolve)),0)
    const ended = await tool('await_party_turn',{...pin(guest),captain:cap.self.id,startRev:4,startKills:1,waitMs:1})
    assert.deepEqual([ended.status,ended.reason],['finished','rune_changed'])
  }
  const dusk = {rev:4,action:'train',member:'Runekeeper',skill:'dusk'}
  await owner(dusk)
  await stop()
  // Stage the design's wounded, charged Lantern on the same populated namespace.
  const wounded = new DatabaseSync(join(state,rel))
  const lantern = 'e-40'
  try {
    const {x,z} = wounded.prepare('SELECT x,z FROM enemies WHERE id=?').get(lantern)
    wounded.prepare("UPDATE players SET x=?,z=?,hp=12,level=5,xp=200,sigil='stone' WHERE id=?").run(x,z,cap.self.id)
    wounded.prepare('UPDATE enemies SET hp=27 WHERE id=?').run(lantern)
    wounded.prepare('INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES(?,2)').run(lantern)
  } finally { wounded.close() }
  await boot(2)
  await cool(cap)
  await owner({rev:5,action:'engage',target:lantern,opener:'Runekeeper'})
  const guestReady = () => tool('await_party_turn',{...pin(guest),captain:cap.self.id,startRev:5,startKills:1,waitMs:1})
  await capture('spectator',cap.self.id)
  const beforeRollback = await guestReady()
  const risk = s => s.enemies.find(e=>e.id===s.battle.target).forecast
  // A Watchfire reader adds a confirmation for Guard to this charge.
  // Validate that addition independently of the older Mark forecast.
  async function chargedForecast(state) {
    const {tools} = await client.listTools()
    const supports = name => Object.hasOwn(tools.find(t=>t.name===name).inputSchema.properties,'signal')
    const canQuote = supports('act_in_world')
    assert.equal(supports('companion_turn'),canQuote)
    const forecast = risk(state)
    assert.deepEqual(risk(await watch(cap)),forecast)
    assert.equal(Object.hasOwn(forecast,'guardBasis'),canQuote)
    const {guardBasis,...shared} = forecast
    if (canQuote) {
      const {binding,...facts} = guardBasis
      assert.match(binding,/^[0-9a-f]{64}$/)
      assert.deepEqual(facts,{captain:cap.self.id,rev:6,target:lantern,hp:27,cost:3})
    }
    return shared
  }
  const f = await chargedForecast(beforeRollback)
  assert.deepEqual([f.incomingDamage,f.markCounterDamage,f.guardedDamage],[12,9,3])
  const lanternView = beforeRollback.enemies.find(e=>e.id===beforeRollback.battle.target)
  assert.match(oldWarning(lanternView,12,false).text,/−12 HP · Lethal/)
  await boot(1)
  await owner(dusk)
  assert.deepEqual(await chargedForecast(await guestReady()),f)
  // Decide from the pre-rollback public advice. No fresh version nonce is required.
  const decision = {action:f.markCounterDamage < beforeRollback.self.hp && f.incomingDamage >= beforeRollback.self.hp ? 'mark':'guard'}
  if (decision.action === 'mark') decision.target = beforeRollback.battle.target
  const response = await tool('companion_turn',{...pin(guest),captain:cap.self.id,
    rev:beforeRollback.self.rev,expedition:beforeRollback.expedition,...decision})
  assert.equal(response.self.hp,3)
  assert.deepEqual(response.lastPartyRune,{skill:'dusk',amount:3,foe:'Mire Lantern'})
  await boot(2)
  assert.deepEqual((await look(guest)).tactics.lastRune,{skill:'dusk',amount:3})
  assert.equal((await look(cap)).tactics.lastRune,undefined)
  console.log('Passed original → compatible → enabled → compatible → enabled. Linked Mark, exact retry, private note, replay, grants and shared XP survived.')
} finally {try {await stop()} finally {await rm(dir,{recursive:true,force:true})}}
