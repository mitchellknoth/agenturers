// node proof/watchfire.mjs — all credentials, Workers and SQLite files are disposable.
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

const dir = await mkdtemp(join(tmpdir(), 'watchfire-'))
const state = join(dir,'state'), current = resolve('grok'), old = join(dir,'grok')
let worker, clients = []
async function stop() {
  await Promise.all(clients.map(c => c.close()))
  clients = []
  await worker?.stop()
  worker = null
}
async function boot(source) {
  await stop()
  worker = await unstable_dev(join(source,'worker.mjs'),{config:join(source,'wrangler.jsonc'),local:true,
    persistTo:state,logLevel:'error',experimental:{watch:false,disableDevRegistry:true,disableExperimentalWarning:true}})
  for (const name of ['captain','guest','rival']) {
    const client = new Client({name,version:'1'})
    await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+worker.port+'/mcp')))
    clients.push(client)
  }
}
async function fixture(fn) {
  await stop()
  const file = (await readdir(state,{recursive:true})).find(f => f.includes('WorldRoom') && f.endsWith('.sqlite'))
  const db = new DatabaseSync(join(state,file))
  try { fn(db) } finally { db.close() }
}
async function call(i,name,args,reject=false) {
  const result = await clients[i].callTool({name,arguments:args})
  if (reject) {
    assert.ok(result.isError, name+' should reject')
    if (reject instanceof RegExp) assert.match(result.content[0].text,reject)
    return
  }
  assert.ok(!result.isError, result.content[0].text)
  return result.structuredContent
}
const auth = []
async function enter(i,name,party) {
  const s = await call(i,'enter_world',{name,role:'warden',party})
  auth[i] = {expectedHero:s.self.id,token:s.token}
}
const look = i => call(i,'inspect_world',auth[i])
const captain = () => auth[0].expectedHero
const watch = () => call(1,'watch_world',{id:captain(),replay:true})
const act = (i,cmd,reject) => call(i,'act_in_world',{...auth[i],...cmd},reject)
const guest = (cmd,reject) => call(1,'companion_turn',{...auth[1],captain:captain(),...cmd},reject)
const foe = s => s.enemies.find(e => e.id === 'e-40')
async function ready() { const s = await watch(); await delay(s.tactics.cooldownMs+5) }
try {
  const tar = join(dir,'base.tar')
  execFileSync('git',['archive','--output='+tar,'f104063d0b0380855174929294269cd84db2b316','grok/*.mjs','grok/wrangler.jsonc'])
  execFileSync('tar',['xf',tar,'-C',dir])
  await symlink(resolve('node_modules'),join(dir,'node_modules'))
  await mkdir(join(old,'dist'))
  await writeFile(join(old,'dist/index.html'),'Local resource')
  await boot(old)
  await enter(0,'Marshal',['Ironwright'])
  await enter(1,'Ironwright',[])
  await enter(2,'Watchtower',[])
  await act(0,{action:'assign',rev:0,member:'Ironwright',controller:auth[1].expectedHero})
  await boot(current)
  assert.equal((await look(1)).tactics.watchfire,undefined)
  await fixture(db => {
    // Place a pre-trained L4 party at the guardian. This historical rehearsal never requests training.
    db.exec("UPDATE players SET level=4,xp=150,x=(SELECT x FROM enemies WHERE id='e-40'),z=(SELECT z FROM enemies WHERE id='e-40')")
    db.prepare("INSERT INTO watchfire VALUES(?,'shelter',1)").run(captain())
    db.prepare("INSERT INTO watchfire VALUES(?,'flare',1)").run(auth[1].expectedHero)
    db.prepare('UPDATE players SET rev=1 WHERE id=?').run(auth[1].expectedHero)
    db.exec("INSERT INTO elite_counters(enemy,phase) VALUES('e-40',2)")
    db.prepare("UPDATE parties SET ironwright='cover' WHERE player=?").run(captain())
  })
  await boot(current)
  const lesson = (await look(1)).tactics.watchfire
  const mine = (await look(0)).tactics.watchfire
  assert.deepEqual(mine.formation['e-40'],{turn:1,openers:['Marshal']})
  assert.equal((await watch()).tactics.watchfire,undefined)
  assert.equal((await call(1,'view_world',auth[1])).tactics.watchfire,undefined)
  await act(0,{action:'engage',target:'e-40',opener:'Ironwright',rev:1})
  const basis = foe(await watch()).forecast.guardBasis
  assert.ok(basis)
  const signal = {kind:lesson.kind,learnedRev:lesson.learnedRev,...basis}
  const cmd = {action:'guard',rev:2,signal}
  const wait = await call(1,'await_party_turn',{...auth[1],captain:captain(),startRev:1,startKills:0,waitMs:1})
  assert.equal(wait.status,'ready')
  assert.equal(wait.tactics.watchfire,undefined)
  cmd.expedition = wait.expedition
  await ready()
  await act(0,{...cmd,expedition:undefined,signal:{...signal,kind:'shelter'}},true)
  await guest({...cmd,signal:{...signal,cost:signal.cost+1}},true)
  await guest({...cmd,signal:{...signal,learnedRev:0}},true)
  // A third authenticated captain guards three times, restoring the charged
  // phase without changing the target's HP, the guest's cost or captain rev.
  await act(2,{action:'engage',target:'e-40',rev:0})
  for (let rev=1;rev<=3;rev++) {
    await delay((await look(2)).tactics.cooldownMs+5)
    await act(2,{action:'guard',rev})
  }
  const renewed = foe(await watch()).forecast.guardBasis
  assert.deepEqual({...renewed,binding:null},{...basis,binding:null})
  assert.notEqual(renewed.binding,basis.binding)
  await guest(cmd,true)
  assert.equal((await watch()).self.rev,2)
  Object.assign(cmd.signal,renewed)
  const results = await Promise.all([guest(cmd),guest(cmd)])
  assert.ok(results.every(s=>s.self.rev === 3 && s.battle.setup === 'cover'))
  assert.equal((await look(1)).self.rev,1)
  let publicState = await watch()
  const last = publicState.replay.at(-1)
  assert.equal(last.signal,'flare')
  assert.equal(last.response.damage,basis.cost)
  assert.equal(foe(publicState).markedMs > 0,true)
  assert.equal(publicState.events.filter(e=>e.signal === 'flare').length,1)
  assert.doesNotMatch(JSON.stringify(publicState),/learnedRev|guardBasis.*learnedRev/)
  await boot(old)
  // Old readers still understand native Cover + Mark and reject a signed Guard.
  publicState = await watch()
  assert.equal(publicState.battle.setup,'cover')
  assert.ok(foe(publicState).markedMs > 0)
  await ready()
  await act(0,{...cmd,rev:3,expedition:undefined},/unrecognized|invalid/i)
  assert.equal((await watch()).self.rev,3)
  await ready()
  const hit = await act(0,{action:'strike',target:'e-40',rev:3})
  assert.equal(hit.self.rev,4)
  assert.ok(!hit.battle.setup)
  await boot(current)
  await guest(cmd)
  await guest({...cmd,signal:{...signal,hp:signal.hp-1}},true)
  assert.equal((await watch()).self.rev,4)
  await ready()
  await guest({action:'guard',rev:4})
  await ready()
  publicState = await watch()
  const ownBasis = foe(publicState).forecast.guardBasis
  const own = {action:'guard',rev:5,signal:{...ownBasis,kind:mine.kind,learnedRev:mine.learnedRev}}
  await act(0,own)
  assert.equal((await watch()).replay.at(-1).signal,'shelter')
  await boot(old)
  assert.equal((await watch()).battle.setup,'cover')
  await ready()
  await guest({action:'rest',rev:6})
  await boot(current)
  assert.ok(!(await watch()).battle.setup)
  assert.equal((await look(0)).tactics.watchfire.kind,'shelter')
  assert.equal((await look(1)).tactics.watchfire.kind,'flare')
  console.log('Old → reader → old → reader → old → reader. Guest Flare + native Cover, captain Shelter, old Strike/Rest and exact guest retries verified.')
} finally { await stop(); await rm(dir,{recursive:true,force:true}) }
