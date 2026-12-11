import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { startNativeWorker } from './native-worker.mjs'

test('staging serves the C1 client module graph and authenticated match API on one origin', async t => {
  const worker = await startNativeWorker(t,undefined,'staging/wrangler.jsonc')
  const seen = new Set()
  async function asset(reference, base=worker.origin) {
    const resolved = new URL(reference,base)
    assert.equal(resolved.origin,worker.origin,'external asset '+resolved.href)
    const path = resolved.pathname+resolved.search
    if (seen.has(path)) return
    seen.add(path)
    const response = await worker.request(path)
    assert.equal(response.status,200,path)
    const url = new URL(response.url)
    assert.equal(url.origin,worker.origin)
    const source = await response.text()
    if (path === '/' || path.endsWith('.html')) {
      assert.match(response.headers.get('content-type'),/text\/html/)
      for (const [,src] of source.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/g)) {
        await asset(src,url)
      }
    } else if (path.endsWith('.mjs')) {
      assert.match(response.headers.get('content-type'),/javascript/,path)
      for (const [,src] of source.matchAll(/^\s*(?:import\s*(?:[^;'"\n]*?\bfrom\s*)?|export\s+[^;'"\n]*?\bfrom\s*)['"]([^'"]+)['"]/gm)) {
        await asset(src,url)
      }
    } else assert.match(response.headers.get('content-type'),/text\/css/,path)
  }
  await asset('/')
  await asset('/import.html')
  assert.ok(seen.has('/hollow-v1/fight.mjs'))
  assert.ok(seen.has('/portable/export.mjs'))
  for (const path of ['/tests/portable_export.py','/match-server/worker.mjs','/wrangler.jsonc']) {
    assert.equal((await worker.request(path)).status,404,path)
  }

  assert.equal((await worker.request('/passport')).status,401)
  const guest = await worker.request('/guest','POST')
  assert.equal(guest.status,201)
  const cookie = guest.headers.get('set-cookie').split(';')[0]
  const card = await worker.request('/cards','POST',{
    revision:'a'.repeat(64),primaryClass:'Utility',rulesVersion:'hollow-card-v1'
  },cookie)
  assert.equal(card.status,200)
  const {copyId,combatRevision} = await card.json()
  const match = await worker.request('/matches','POST',{copyId,combatRevision},cookie)
  assert.equal(match.status,200)
  const {matchId} = await match.json()
  const command = {commandId:'staging-turn',expectedSeq:0,action:'mark'}
  const move = await worker.request('/matches/'+matchId+'/commands','POST',command,cookie)
  assert.equal(move.status,200)
  const snapshot = await worker.request('/matches/'+matchId,'GET',undefined,cookie)
  assert.equal(snapshot.status,200)
  const board = await snapshot.json()
  assert.equal(board.seq,1)
  assert.equal(board.card.copyId,copyId)
  const namespaces = await readdir(join(worker.stateDirectory,'v3/do'))
  assert.ok(namespaces.includes('agenturers-c1-staging-MatchRoom'))
  assert.ok(namespaces.includes('agenturers-c1-staging-Passport'))
  assert.ok(!namespaces.some(name => name.startsWith('agenturers-match-local-')))
})

async function betaFixture(t, vars={}, limits={}) {
  const dir = await mkdtemp(join(tmpdir(),'beta-policy-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const config = JSON.parse(await readFile('staging/wrangler.jsonc','utf8'))
  delete config.build
  delete config.assets
  config.main = resolve('staging',config.main)
  Object.assign(config.vars,vars)
  const setLimits = limits => {
    for (const binding of config.ratelimits) {
      if (Object.hasOwn(limits,binding.name)) binding.simple.limit = limits[binding.name]
    }
  }
  setLimits(limits)
  const file = join(dir,'wrangler.json')
  const save = () => writeFile(file,JSON.stringify(config))
  await save()
  const worker = await startNativeWorker(t,undefined,file)
  return {worker,async configure(vars,limits={}) {
    setLimits(limits)
    Object.assign(config.vars,vars)
    await save()
    await worker.restart()
  }}
}

test('guest admission closes without stranding an accepted move', async t => {
  const {worker,configure} = await betaFixture(t,{GUEST_ADMISSION_CAP:'1'})
  const attempts = await Promise.all([worker.request('/guest','POST'),worker.request('/guest','POST')])
  assert.deepEqual(attempts.map(r=>r.status).sort(),[201,503])
  const cookie = attempts.find(r=>r.status===201).headers.get('set-cookie').split(';')[0]
  const approved = await worker.request('/cards','POST',{
    revision:'a'.repeat(64),primaryClass:'Defense',rulesVersion:'hollow-card-v1'
  },cookie)
  const {copyId,combatRevision} = await approved.json()
  const {matchId} = await (await worker.request('/matches','POST',{copyId,combatRevision},cookie)).json()
  const path = '/matches/'+matchId
  const cmd = {commandId:'first',expectedSeq:0,action:'guard'}
  const accepted = await (await worker.request(path+'/commands','POST',cmd,cookie)).json()
  assert.equal(accepted.status,200)
  await configure({GUEST_ADMISSION_CAP:'2',GUEST_ADMISSIONS:'paused'})
  assert.equal((await worker.request('/guest','POST')).status,503)
  const resumed = await (await worker.request(path,'GET',undefined,cookie)).json()
  assert.equal(resumed.seq,1)
  assert.equal(resumed.card.copyId,copyId)
  assert.equal(resumed.card.combatRevision,combatRevision)
  assert.deepEqual(await (await worker.request(path+'/commands','POST',cmd,cookie)).json(),accepted)
  await configure({GUEST_ADMISSIONS:'open'})
  assert.equal((await worker.request('/guest','POST')).status,201)
  assert.equal((await worker.request('/guest','POST')).status,503)
})

test('beta throttles signup, creation and each authenticated guest independently', async t => {
  const {worker,configure} = await betaFixture(t,{}, {SIGNUP_RATE:2,MATCH_CREATE_RATE:1,PLAYER_RATE:4})
  const signup = () => worker.request('/guest','POST')
  const cookies = []
  for (let i=0;i<2;i++) {
    const guest = await signup()
    assert.equal(guest.status,201)
    cookies.push(guest.headers.get('set-cookie').split(';')[0])
  }
  const rejected = await signup()
  assert.equal(rejected.status,429)
  assert.equal(rejected.headers.get('retry-after'),'60')
  const [a,b] = cookies
  const create = cookie => worker.request('/matches','POST',undefined,cookie)
  const match = await create(a)
  assert.equal(match.status,200)
  const {matchId} = await match.json()
  assert.equal((await create(a)).status,429)
  assert.equal((await create(b)).status,200)
  const path = '/matches/'+matchId
  assert.equal((await worker.request(path,'GET',undefined,b)).status,403)
  assert.equal((await worker.request(path,'GET',undefined,a)).status,200)
  assert.equal((await worker.request('/passport','GET',undefined,a)).status,200)
  const cmd = {commandId:'limited',expectedSeq:0,action:'guard'}
  assert.equal((await worker.request(path+'/commands','POST',cmd,a)).status,429)
  assert.equal((await worker.request('/passport','GET',undefined,b)).status,200)
  await configure({},{PLAYER_RATE:10})
  const resumed = await worker.request(path,'GET',undefined,a)
  assert.equal(resumed.status,200)
  assert.equal((await resumed.json()).seq,0)
})

test('source limit applies before authentication and session allocation', async t => {
  const {worker} = await betaFixture(t,{}, {SOURCE_RATE:1})
  assert.equal((await worker.request('/passport')).status,401)
  const rejected = await worker.request('/guest','POST')
  assert.equal(rejected.status,429)
  assert.equal(rejected.headers.get('set-cookie'),null)
})

test('a persisted beta deadline rejects the same cookie and bearer after expiry', async t => {
  const {worker} = await betaFixture(t)
  const start = Date.now()
  const signup = await worker.request('/guest','POST')
  const cookie = signup.headers.get('set-cookie').split(';')[0]
  const match = await worker.request('/matches','POST',undefined,cookie)
  const {matchId} = await match.json()
  assert.ok(matchId)
  const path = '/matches/'+matchId
  const bearerRead = () => fetch(worker.origin+path,{
    headers:{authorization:'Bearer '+cookie.slice(cookie.indexOf('=')+1)}
  })
  assert.equal((await bearerRead()).status,200)
  await worker.stop()
  const {DatabaseSync} = await import('node:sqlite')
  const dir = join(worker.stateDirectory,'v3/do/agenturers-c1-staging-Passport')
  let sessions = 0
  for (const file of await readdir(dir)) {
    if (!/^[0-9a-f]{64}\.sqlite$/.test(file)) continue
    const db = new DatabaseSync(join(dir,file))
    try {
      const session = db.prepare('SELECT expiresAt FROM guest_session').get()
      if (!session) continue
      const lifetime = 7 * 24 * 60 * 60 * 1000
      assert.ok(session.expiresAt >= start+lifetime && session.expiresAt <= Date.now()+lifetime)
      db.exec('UPDATE guest_session SET expiresAt=0')
      sessions++
    } finally { db.close() }
  }
  assert.equal(sessions,1)
  await worker.restart()
  assert.equal((await worker.request('/passport','GET',undefined,cookie)).status,401)
  assert.equal((await bearerRead()).status,401)
  assert.equal((await worker.request(path+'/commands','POST',{
    commandId:'expired',expectedSeq:0,action:'guard'
  },cookie)).status,401)
})
