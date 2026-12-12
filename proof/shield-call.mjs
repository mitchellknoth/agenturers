// Two independent MCP clients, one disposable workerd namespace, no delegated seats.
import assert from 'node:assert/strict'
import {execFileSync, spawn} from 'node:child_process'
import {mkdtemp,rm,symlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {unstable_dev} from 'wrangler'

const temp = await mkdtemp(join(tmpdir(),'shield-call-'))
const old = join(temp,'grok'), current = resolve('grok'), clients = []
let worker, origin
async function stop() {
  await Promise.all(clients.splice(0).map(c=>c.close()))
  await worker?.stop()
}
async function boot(source, realm) {
  await stop()
  worker = await unstable_dev(join(source,'worker.mjs'),{config:join(source,'wrangler.jsonc'),
    local:true,persistTo:join(temp,realm),logLevel:'error',
    experimental:{disableExperimentalWarning:true,disableDevRegistry:true,watch:false}})
  origin = 'http://127.0.0.1:'+worker.port
  for (let i=0;i<2;i++) {
    const c = new Client({name:'local-captain-'+i,version:'1'})
    await c.connect(new StreamableHTTPClientTransport(new URL('/mcp',origin)))
    clients.push(c)
  }
  assert.equal((await clients[0].listTools()).tools.length,8)
}
async function tool(i,name,args,error) {
  const r = await clients[i].callTool({name,arguments:args})
  if (error) {
    assert.ok(r.isError,name+' should decline')
    assert.match(r.content[0].text,error)
  } else {
    assert.ok(!r.isError,r.content[0].text)
    return r.structuredContent
  }
}
async function captain(i,name,role,party) {
  const {self,token} = await tool(i,'enter_world',{name,role,party})
  const auth = {token,expectedHero:self.id}
  const look = () => tool(i,'inspect_world',auth)
  const watch = () => tool(i,'watch_world',{id:self.id,replay:true})
  const send = (args,error) => tool(i,'act_in_world',{...auth,...args},error)
  async function act(action,extra={}) {
    const s = await look()
    if (s.tactics.cooldownMs) await sleep(s.tactics.cooldownMs+10)
    return send({rev:s.self.rev,action,brief:true,...extra})
  }
  async function travel(target) {
    for (const [x,z] of [[-11,-4],[-22,-5],[-34,-5],[-45.6,-2]]) {
      assert.equal((await act('move',{x,z})).battle,null)
    }
    return act('engage',{target})
  }
  return {auth,look,watch,act,send,travel}
}
async function browser(scene, data) {
  const python = process.env.SHIELD_PYTHON
  if (!python) return
  const proc = spawn(python,['proof/shield-browser.py',origin,scene],{stdio:['pipe','inherit','inherit']})
  proc.stdin.end(JSON.stringify(data))
  assert.equal(await new Promise(resolve=>proc.on('close',resolve)),0)
}
try {
  const base = execFileSync('git',['rev-parse','--verify','5e10c5b^{commit}'],{encoding:'utf8'}).trim()
  const tar = join(temp,'original.tar')
  execFileSync('git',['archive','--output='+tar,base,'grok','match-server/hollow-v1'])
  execFileSync('tar',['xf',tar,'-C',temp])
  await symlink(resolve('node_modules'),join(temp,'node_modules'))
  execFileSync(process.execPath,[join(old,'build.mjs')])
  await boot(old,'shared')
  await browser('legacy',{})
  const a = await captain(0,'Herald','ranger',['Watchtower'])
  const b = await captain(1,'Aegis','warden',['Ironwright'])
  const target = (await a.look()).hunts.find(h=>h.name==='Mire Lantern').id
  const attack = async (p, ask=false) => p.act('strike',{target,...(ask && {guardCall:'ask',shieldQuote:(await p.look()).tactics.shield.quotes.strike})})
  // A pre-column namespace already has the first counter and both real saves.
  await a.travel(target)
  await attack(a)
  await boot(current,'shared')
  assert.deepEqual((await a.look()).tactics.shield.ask,['strike','mark'])
  const offered = await attack(a,true)
  assert.equal(offered.self.hp,51)
  assert.equal(offered.self.rev,7)
  assert.ok(offered.rallies.find(h=>h.id===target).guardCallMs>0)
  const distant = await b.look()
  assert.ok(!distant.enemies.some(e=>e.id===target))
  assert.ok(distant.hunts.find(h=>h.id===target).guardCallMs>0)
  assert.equal(distant.tactics.shield,undefined)
  await b.travel(target)
  await boot(current,'shared')
  const {key,cost,nextSlot} = (await b.look()).tactics.shield.answer
  assert.deepEqual([cost,nextSlot],[6,1])
  for(const view of [await a.watch(),await b.watch(),await tool(1,'view_world',b.auth)]) {
    assert.equal(view.tactics.shield,undefined)
    assert.ok(!JSON.stringify(view).includes(key))
  }
  const guard = {action:'guard',rev:5,guardCall:key,shieldQuote:{damage:0,cost}}
  const paid = await b.send(guard)
  assert.equal(paid.self.hp,84)
  assert.equal(paid.hunts.find(h=>h.id===target).creditMs,0)
  assert.equal((await b.send(guard)).self.rev,6)
  const ack = await a.look()
  assert.deepEqual(ack.tactics.shield,{answered:true})
  assert.deepEqual(ack.battle,offered.battle)
  assert.deepEqual(ack.self,offered.self)
  for(const [p,action] of [[a,'strike'],[b,'strike'],[b,'guard'],[a,'strike'],[b,'strike'],[b,'guard'],[a,'strike']])
    await p.act(action,action==='strike'?{target}:{})
  const reverse = await attack(b,true)
  assert.equal(reverse.enemies.find(e=>e.id===target).hp,33)
  const offer = (await a.look()).tactics.shield.answer
  await a.act('guard',{guardCall:offer.key,shieldQuote:{damage:0,cost:offer.cost}})
  await attack(b)
  await attack(b)
  const finish = await b.look()
  const foe = finish.enemies.find(e=>e.id===target)
  assert.equal(foe.forecast.charged,true)
  assert.equal(foe.forecast.unmarkedStrikeDamage ?? foe.forecast.strikeDamage,foe.hp)
  await attack(b)
  await boot(current,'shared')
  for(const [p,hp,rev] of [[a,9,11],[b,12,14]]) {
    const s = await p.look()
    assert.deepEqual([s.self.hp,s.self.rev,s.self.xp,s.self.kills,s.self.level],[hp,rev,140,1,3])
    assert.equal(s.hunts.find(h=>h.id===target).earned,true)
  }
  assert.equal((await a.watch()).replay.at(-1).after.xp,0)
  console.log('Mutual calls: Herald 9 HP/rev 11, Aegis 12 HP/rev 14. Each received 140 XP and one trophy.')

  await boot(current,'rollback')
  const caller = await captain(0,'Herald','ranger',['Watchtower'])
  const helper = await captain(1,'Aegis','warden',['Ironwright'])
  await caller.travel(target)
  await attack(caller)
  if (process.env.SHIELD_PYTHON) await browser('ask',caller.auth)
  else await attack(caller,true)
  await helper.travel(target)
  const stale = {action:'guard',rev:5,guardCall:(await helper.look()).tactics.shield.answer.key,shieldQuote:{damage:0,cost:6}}
  await browser('stale',{helper:helper.auth,caller:caller.auth})
  if (!process.env.SHIELD_PYTHON) await caller.act('guard')
  await helper.send(stale,/409/)
  assert.deepEqual([(await helper.look()).self.hp,(await helper.look()).self.rev],[90,5])
  await helper.act('guard')
  assert.deepEqual([(await helper.look()).self.hp,(await helper.look()).self.rev],[84,6])
  await attack(caller,true)
  const oldKey = (await helper.look()).tactics.shield.answer.key
  await boot(old,'rollback')
  const oldGuard = {action:'guard',rev:6,guardCall:oldKey,shieldQuote:{damage:0,cost:6}}
  await helper.send(oldGuard,/guardCall|invalid|unrecognized/i)
  for(const who of [helper,caller,helper]) await who.act('guard')
  await boot(current,'rollback')
  assert.equal((await helper.look()).hunts.find(h=>h.id===target).charged,true)
  assert.equal((await helper.look()).tactics.shield?.answer,undefined)
  await helper.send({...oldGuard,rev:8},/409/)
  console.log('Stale Guard preserved 90 HP/rev 5. Plain Guard spent 6 HP. Legacy resolver cleared the call through a whole cycle.')
} finally {try {await stop()} finally {await rm(temp,{recursive:true,force:true})}}
