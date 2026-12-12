// Run from the checkout root. All state and Worker traffic are local.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, symlink, rm, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'
import { unstable_dev } from 'wrangler'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const r27 = '8f7c6328c14e1e911d8fcad77d03d010d0a9f32c'
const tmp = await mkdtemp(join(tmpdir(),'sigil-record-'))
const state = join(tmp,'state'), original = join(tmp,'grok'), current = resolve('grok')
let worker, client
async function stop() {
  try { await client?.close() } finally { await worker?.stop() }
  client = worker = undefined
}
async function boot(source) {
  await stop()
  worker = await unstable_dev(join(source,'worker.mjs'),{config:join(source,'wrangler.jsonc'),
    local:true,persistTo:state,logLevel:'error',experimental:{disableExperimentalWarning:true,disableDevRegistry:true,watch:false}})
  client = new Client({name:'sigil-record-local',version:'1'})
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+worker.port+'/mcp')))
  assert.equal((await client.listTools()).tools.length,8)
}
async function call(tool,args,fail=false) {
  const response = await client.callTool({name:tool,arguments:args})
  if (fail) {
    assert.ok(response.isError)
    assert.match(response.content[0].text,/conflict/i)
  } else {
    assert.ok(!response.isError,response.content[0].text)
    return response.structuredContent
  }
}
try {
  const tar = join(tmp,'r27.tar')
  execFileSync('git',['archive','--output='+tar,r27,'grok/*.mjs','grok/wrangler.jsonc'])
  execFileSync('tar',['xf',tar,'-C',tmp])
  await symlink(resolve('node_modules'),join(tmp,'node_modules'))
  await mkdir(join(original,'dist'))
  await writeFile(join(original,'dist/index.html'),'Local SDK fixture')
  await boot(original)
  const hero = await call('enter_world',{name:'Private captain',role:'warden',party:[]})
  const auth = {token:hero.token,expectedHero:hero.self.id}
  const look = () => call('inspect_world',auth)
  const watch = () => call('watch_world',{id:hero.self.id,replay:true})
  const act = async (args,fail) => {
    await delay((await look()).tactics.cooldownMs+10)
    return call('act_in_world',{...auth,...args},fail)
  }
  // Seed only the entry level. All later changes use real Worker commands.
  await stop()
  const file = (await readdir(state,{recursive:true})).find(f=>f.includes('WorldRoom') && f.endsWith('.sqlite'))
  const db = new DatabaseSync(join(state,file))
  try { db.prepare('UPDATE players SET level=2,xp=50 WHERE id=?').run(hero.self.id) } finally { db.close() }
  await boot(original)
  await act({action:'attune',sigil:'stone',rev:0})
  await boot(current)
  assert.equal((await look()).sigilRecord,undefined)
  assert.equal((await watch()).self.sigil,'stone')
  const choice = {action:'attune',sigil:'ember',rev:1}
  await delay((await look()).tactics.cooldownMs+10)
  const racing = await Promise.all(['ember','bloom'].map(sigil=>client.callTool({name:'act_in_world',
    arguments:{...auth,...choice,sigil}})))
  // Either confirmation can win. The loser must see a revision conflict.
  assert.equal(racing.filter(r=>!r.isError).length,1)
  assert.match(racing.find(r=>r.isError).content[0].text,/conflict/i)
  const accepted = racing.find(r=>!r.isError).structuredContent.self.sigil
  if (accepted !== 'ember') {
    await act({...choice,sigil:accepted})
    await act({...choice,rev:2})
  }
  const rev = (await look()).self.rev
  assert.deepEqual((await look()).sigilRecord.choice,{rev,level:2,sigil:'ember'})
  await act({action:'engage',rev,target:'e-0'})
  const strike = {action:'strike',rev:rev+1,target:'e-0',brief:true}
  assert.equal((await act(strike)).sigilRecord,undefined)
  await act(strike)
  await act({...strike,action:'mark'},true)
  const observed = (await watch()).sigilRecord
  assert.deepEqual(observed.moments,[{rev:rev+2,seat:'Leader',foe:'wraith 1',sigil:'ember',action:'strike',
    hp:(await look()).self.hp,damage:17,finished:false}])
  assert.deepEqual((await call('view_world',auth)).sigilRecord,observed)
  await boot(original)
  assert.equal((await look()).sigilRecord,undefined)
  await act({action:'flee',rev:rev+2})
  await act({action:'rest',rev:rev+3})
  await act({action:'attune',sigil:'stone',rev:rev+4})
  await boot(current)
  assert.equal((await look()).self.sigil,'stone')
  assert.deepEqual((await watch()).sigilRecord,{choice:null,moments:observed.moments})
  await boot(original)
  await act({action:'attune',sigil:'ember',rev:rev+5})
  await boot(current)
  await act(strike) // The old exact retry cannot restore the previous choice date.
  await act({action:'rest',rev:rev+6})
  assert.equal((await look()).self.sigil,'ember')
  assert.deepEqual((await look()).sigilRecord,{choice:null,moments:observed.moments})
  console.log('R27 upgrade, competing confirmations, exact retry, both rollback switches and public/card readback passed.')
} finally { try { await stop() } finally { await rm(tmp,{recursive:true,force:true}) } }
