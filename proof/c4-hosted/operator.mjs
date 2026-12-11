// Bundled with one historical backend at a time. No public recovery entrypoint.
import { DurableObject } from 'cloudflare:workers'
import ingress, { MatchRoom as Room, Passport as Guest } from './match-server/worker.mjs'
import { initial, transition } from './match-server/rules.mjs'

const ordered=value=>Array.isArray(value)?value.map(ordered):value && typeof value==='object'?
  Object.fromEntries(Object.keys(value).sort().map(k=>[k,ordered(value[k])])):value
const same=(a,b,label)=>{if(JSON.stringify(ordered(a))!==JSON.stringify(ordered(b))) throw Error(label)}
const actions=[...Array.from({length:6},()=>['guard','strike','end']).flat(),'strike']
const controlName='c4-private-rehearsal'
const recovery=Base=>class extends Base {
  async quiet(){
    await this.ctx.storage.deleteAlarm()
    return await this.ctx.storage.getAlarm()
  }
  bookmark(){return this.ctx.storage.getCurrentBookmark()}
  scheduleRestore(bookmark){return this.ctx.storage.onNextSessionRestoreBookmark(bookmark)}
  restartForRestore(){this.ctx.abort('private C4 recovery')}
}
export class MatchRoom extends recovery(Room) {
  audit(){
    const sql=this.ctx.storage.sql
    return {row:sql.exec('SELECT id,owner,version,roster,seq FROM match_state').one(),
      outbox:sql.exec('SELECT id,delivered,committedAt FROM outbox').toArray()}
  }
}
export class Passport extends recovery(Guest) {
  receipts(){return this.ctx.storage.sql.exec('SELECT outcomeId,awarded,payload FROM receipts').toArray()}
}

export class Coordinator extends DurableObject {
  async tick(){
    // Serialize control transitions even if two schedule deliveries overlap.
    return this.ctx.blockConcurrencyWhile(async()=>{
      const storage=this.ctx.storage,sql=storage.sql
      sql.exec('CREATE TABLE IF NOT EXISTS evidence(step TEXT PRIMARY KEY, time INTEGER, data TEXT)')
      const log=(step,data)=>sql.exec('INSERT INTO evidence VALUES(?,?,?)',step,Date.now(),JSON.stringify(data))
      let stage=await storage.get('stage')??'start'
      // The first hosted version halted while reading through a just-aborted stub.
      // Resume validation only with the recorded undo pair and that exact failure.
      if (stage==='halt' && RELEASE==='old') {
        const prior=sql.exec("SELECT data FROM evidence WHERE step='failure'").toArray()[0]
        const failure=prior && JSON.parse(prior.data)
        if (failure?.stage==='restore' && failure.message==='private C4 recovery' &&
            (await storage.get('undo'))?.length===2 && !await storage.get('resumedVerification')) {
          stage='verify'
          await storage.put({stage,resumedVerification:true})
        }
      }
      if (stage==='halt' || stage==='done') return
      if ((stage==='upgrade')!== (RELEASE==='current')) return
      try {
        const call=async(path,method='GET',body,cookie,expected=200)=>{
          const origin='https://synthetic.invalid'
          const response=await ingress.fetch(new Request(origin+path,{method,
            headers:{origin,...(cookie && {cookie})},body:JSON.stringify(body)}),this.env)
          same(response.status,expected,'ingress '+method+' '+path+' returned '+response.status)
          return {body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]}
        }
        if(stage==='start'){
          const a=await call('/guest','POST',undefined,undefined,201)
          const b=await call('/guest','POST',undefined,undefined,201)
          const match=(await call('/matches','POST',undefined,a.cookie)).body
          await storage.put({cookie:a.cookie,other:b.cookie,matchId:match.matchId,owner:a.body.playerId,baseline:a.body.progress})
        }
        const get=k=>storage.get(k)
        const owner=await get('owner'),matchId=await get('matchId'),cookie=await get('cookie')
        const path='/matches/'+matchId, room=this.env.MATCHES.getByName(matchId), guest=this.env.PASSPORTS.getByName(owner)
        const board=async()=>(await call(path,'GET',undefined,cookie)).body
        const move=async i=>(await call(path+'/commands','POST',{commandId:'c4-'+i,expectedSeq:i,action:actions[i]},cookie)).body
        const progress=async()=>(await call('/passport','GET',undefined,cookie)).body.progress
        const baseline=await get('baseline')
        const quiet=async()=>{
          const a=await room.audit()
          if(a.outbox.some(r=>r.delivered!==1))throw Error('settlement still pending')
          same(await Promise.all([room.quiet(),guest.quiet()]),[null,null],'alarm quiescence')
        }
        const replay=s=>{
          same(s.version,'hollow-meridian-v1','rules version')
          same(s.events,actions.slice(0,s.seq).map((action,i)=>({seq:i+1,action})),'ordered events')
          const state=s.events.reduce((v,e)=>transition(v,e.action,'c4-'+(e.seq-1),s.pin),initial(s.pin))
          same(s.state,state,'deterministic replay')
        }
        const checkWin=async()=>{
          const s=await board(),a=await room.audit(),p=await progress(),receipts=await guest.receipts()
          replay(s)
          same(s.seq,actions.length,'terminal sequence');same(s.state.boss,0,'terminal victory')
          const ids=['vaultback','cinderlance'].map(id=>baseline.copies.find(c=>c.definitionId===id).copyId)
          same(a.outbox.length,1,'single outbox');same(a.outbox[0].id,'match-'+matchId,'outcome identity')
          same(a.outbox[0].delivered,1,'acknowledged')
          same(receipts.length,1,'single receipt');same(receipts[0].outcomeId,'match-'+matchId,'receipt outcome')
          same(receipts[0].awarded,1,'award bit');same(JSON.parse(receipts[0].payload),{won:true,copies:ids},'receipt played copies')
          same(p.playerXp,1,'player XP');same(p.badges,[{id:'hollow-meridian',outcomeId:'match-'+matchId,featuredCopyId:ids[0]}],'badge')
          same(p.copies,baseline.copies.map(c=>({...c,xp:Number(ids.includes(c.copyId))})),'exact-copy XP')
          return {seq:s.seq,receipts,outbox:a.outbox,progress:p}
        }
        let next
        if(stage==='start'){
          const receipt=await move(0),s=await board(),a=await room.audit()
          replay(s)
          same(JSON.parse(a.row.roster),Object.fromEntries(baseline.copies.map(c=>['copy-'+c.definitionId,c.copyId])),'starter copies')
          await storage.put({old:s,receipt,roster:a.row.roster})
          log('old-match',{matchId,owner,seq:s.seq,version:s.version,roster:JSON.parse(a.row.roster)})
          next='upgrade'
        }else if(stage==='upgrade'){
          same(await board(),await get('old'),'old snapshot on upgrade');same(await move(0),await get('receipt'),'old retry')
          const receipt2=await move(1),cut=await board();replay(cut)
          await storage.put({cut,receipt2});log('upgrade',{seq:cut.seq,release:RELEASE});next='rollback'
        }else if(stage==='rollback'){
          const cut=await board();same(cut,await get('cut'),'rollback snapshot')
          same(await move(1),await get('receipt2'),'rollback retry');replay(cut)
          same((await room.audit()).row.roster,await get('roster'),'rollback pin')
          await call(path,'GET',undefined,await get('other'),403)
          await call(path+'/commands','POST',{commandId:'wrong-seat',action:'end',expectedSeq:2},await get('other'),403)
          await quiet()
          const bookmarks=await Promise.all([room.bookmark(),guest.bookmark()])
          await storage.put({bookmarks,cutTime:Date.now()})
          log('quiet-cut',{seq:cut.seq,bookmarks,alarm:null,receiptCount:(await guest.receipts()).length})
          next='advance'
        }else if(stage==='advance'){
          for(let i=(await board()).seq;i<actions.length;i++)await move(i)
          log('advanced',{seq:(await board()).seq});next='restore'
        }else if(stage==='restore'){
          if((await room.audit()).outbox[0]?.delivered!==1)return
          const win=await checkWin();await storage.put('win',await board())
          log('before-restore',win);await quiet()
          const started=Date.now(),[m,p]=await get('bookmarks')
          const undo=await Promise.all([room.scheduleRestore(m),guest.scheduleRestore(p)])
          await storage.put({undo,started})
          log('undo',{undo,started})
          await storage.put('stage','verify')
          const restarted=await Promise.allSettled([room.restartForRestore(),guest.restartForRestore()])
          same(restarted.map(x=>x.status),['rejected','rejected'],'both aborts')
          next='verify'
        }else if(stage==='verify'){
          // A new tick gets fresh stubs after both aborts. Only read until reconciled.
          const started=await get('started')
          const before=JSON.parse(sql.exec("SELECT data FROM evidence WHERE step='before-restore'").one().data)
          const restored=await board(),a=await room.audit()
          same(restored,await get('cut'),'restored board');replay(restored)
          same(a.row.roster,await get('roster'),'restored roster')
          same(a.outbox,[],'restored outbox');same(await guest.receipts(),[],'restored receipts');same(await progress(),baseline,'restored XP')
          const verified=Date.now()
          log('restored',{seq:restored.seq,verified,recoveryMs:verified-started,
            cutToRecoveryStartMs:started-await get('cutTime'),erasedMoves:actions.length-restored.seq,
            cutToTerminalCommitMs:before.outbox[0].committedAt-await get('cutTime'),outbox:[],receipts:[],progress:baseline})
          next='replay'
        }else if(stage==='replay'){
          const restored=await board()
          same(await move(1),await get('receipt2'),'restored retry')
          for(let i=restored.seq;i<actions.length;i++)await move(i)
          same(await board(),await get('win'),'identical replayed terminal')
          next='reconcile'
        }else if(stage==='reconcile'){
          if((await room.audit()).outbox[0]?.delivered!==1)return
          const win=await checkWin();await quiet()
          log('reconciled',{...win,elapsedSinceRestoreStartMs:Date.now()-await get('started')});next='done'
        }
        await storage.put('stage',next)
      }catch(error){
        log('failed-'+stage,{stage,message:String(error.message).slice(0,240)})
        await storage.put('stage','halt')
      }
    })
  }
}
export default {
  fetch(){return new Response(null,{status:404})},
  scheduled(event,env,ctx){ctx.waitUntil(env.CONTROL.getByName(controlName).tick())}
}
