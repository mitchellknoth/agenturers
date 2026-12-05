import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { existsSync,mkdtempSync,rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { issueGuest } from '../passport-server/ingress.mjs'
import { Duel,privateDuels } from './duel.mjs'
import { advance,initial } from './rules-v1.mjs'

async function fixture(t){
  const dir=mkdtempSync('./.duel-test-'), dbs=new Map(), guests=new Map()
  const env={PASSPORTS:{getByName:id=>({
    initialize:digest=>{guests.set(id,digest);return {}},
    authenticate:digest=>guests.get(id)===digest?{}:null
  })}}
  const [a,b,c]=await Promise.all([0,1,2].map(async()=> (await issueGuest(env,['starter'])).credential))
  function restart(){for(const db of dbs.values()) db.close();dbs.clear()}
  t.after(()=>{restart();rmSync(dir,{recursive:true})})
  let now=100
  const api=privateDuels(env,(id,create)=>{
    const file=dir+'/'+id+'.db'
    if(!create && !existsSync(file))return null
    if(!dbs.has(id))dbs.set(id,new DatabaseSync(file))
    return new Duel(dbs.get(id))
  },()=>now)
  const {id,invite}=await api.create(a)
  return {a,b,c,id,invite,api,restart,expire:()=>{now+=600000}}
}
const cmd=(expectedSeq,action='strike',commandId='move-'+expectedSeq)=>({action,expectedSeq,commandId})

test('invite requires a different signed-in guest and is scoped, expiring and one-use',async t=>{
  const {a,b,c,id,invite,api,expire}=await fixture(t)
  const other=await api.create(a)
  assert.equal((await api.join('fake',id,invite)).status,401)
  assert.equal((await api.join(a,id,invite)).status,403)
  assert.equal((await api.join(b,id,other.invite)).status,403)
  const results=await Promise.all([api.join(b,id,invite),api.join(c,id,invite)])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,403])
  assert.equal((await api.join(b,id,invite)).status,403)
  expire()
  assert.equal((await api.join(b,other.id,other.invite)).status,403)
})
test('only the host can close a waiting invite and closing revokes it',async t=>{
  const {a,b,id,invite,api}=await fixture(t)
  assert.equal((await api.close(b,id)).status,403)
  assert.equal((await api.close(a,id)).status,200)
  assert.equal((await api.join(b,id,invite)).status,403)
  assert.equal((await api.close(a,id)).status,200)
})
test('authenticated seats, replay cursor and fixed action shape',async t=>{
  const {a,b,c,id,invite,api}=await fixture(t)
  assert.equal((await api.command(a,id,cmd(0))).status,409)
  await api.join(b,id,invite)
  assert.equal((await api.command(c,id,cmd(0))).status,403)
  assert.equal((await api.read(c,id)).status,403)
  assert.equal((await api.command(b,id,cmd(0))).status,403)
  assert.equal((await api.command(a,id,{...cmd(0),seat:1})).status,400)
  assert.equal((await api.command(a,id,cmd(0))).seq,1)
  assert.equal((await api.command(b,id,cmd(0))).status,409)
  assert.equal((await api.command(b,id,cmd(1,'mark','move-0'))).seq,2)
  assert.deepEqual((await api.read(a,id,1)).events.map(r=>[r.seq,r.seat,r.action]),[[2,1,'mark']])
  assert.equal((await api.read(b,id,3)).status,400)
})
test('commit followed by lost reply and database reopen recovers the original receipt',async t=>{
  const {a,b,id,invite,api,restart}=await fixture(t)
  await api.join(b,id,invite)
  await assert.rejects(async()=>{await api.command(a,id,cmd(0));throw Error('lost reply')},/lost reply/)
  restart()
  assert.deepEqual(await api.command(a,id,cmd(0)),{status:200,seq:1,commandId:'move-0'})
  assert.equal((await api.command(a,id,cmd(0,'mark'))).status,409)
  assert.equal((await api.read(b,id)).events.length,1)
})
test('two authenticated seats complete an HTTP loopback duel and recover one terminal record',async t=>{
  const {a,b,id,invite,api,restart}=await fixture(t)
  const server=createServer(async(req,res)=>{
    const pieces=[]
    for await(const chunk of req)pieces.push(chunk)
    const result=await api.command(req.headers.authorization?.slice(7),id,JSON.parse(Buffer.concat(pieces)))
    res.writeHead(result.status,{'content-type':'application/json'}).end(JSON.stringify(result))
  })
  server.listen(0,'127.0.0.1');await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  await api.join(b,id,invite)
  for(let i=0;i<5;i++){
    const r=await fetch('http://127.0.0.1:'+server.address().port,{method:'POST',headers:{authorization:'Bearer '+(i%2?b:a)},body:JSON.stringify(cmd(i))})
    assert.equal((await r.json()).seq,i+1)
  }
  const snapshot=await api.read(b,id)
  assert.equal(snapshot.terminal.winnerSeat,0)
  assert.equal(snapshot.terminal.rated,false)
  assert.deepEqual(snapshot.events.reduce((s,e)=>advance(s,e.seat,e.action),initial()),snapshot.state)
  restart()
  assert.equal((await api.command(a,id,cmd(4))).seq,5)
  assert.equal((await api.command(b,id,cmd(5))).status,409)
  assert.deepEqual((await api.read(a,id)).terminal,snapshot.terminal)
})
test('40-ply guard standoff records a draw',async t=>{
  const {a,b,id,invite,api}=await fixture(t)
  await api.join(b,id,invite)
  for(let i=0;i<40;i++)assert.equal((await api.command(i%2?b:a,id,cmd(i,'guard'))).seq,i+1)
  const {terminal}=await api.read(a,id)
  assert.equal(terminal.winnerSeat,null)
  assert.equal(terminal.reason,'turn-limit')
})
