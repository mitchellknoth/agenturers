import { createHash,randomBytes,randomUUID } from 'node:crypto'
import { authenticateGuest } from '../passport-server/ingress.mjs'
import { actions,advance,initial,version } from './rules-v1.mjs'

const fail=(status,error)=>({status,error})
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const digest=(id,token)=>createHash('sha256').update(id+'.'+token).digest('hex')

export class Duel {
  constructor(db){
    this.db=db
    db.exec(`CREATE TABLE IF NOT EXISTS room(slot INTEGER PRIMARY KEY CHECK(slot=1),id TEXT NOT NULL,host TEXT NOT NULL,guest TEXT,
      invite TEXT,expires INTEGER NOT NULL,phase TEXT NOT NULL,rules TEXT NOT NULL,state TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS move(seq INTEGER PRIMARY KEY,seat INTEGER NOT NULL,key TEXT NOT NULL,action TEXT NOT NULL,UNIQUE(seat,key));
      CREATE TABLE IF NOT EXISTS terminal(slot INTEGER PRIMARY KEY CHECK(slot=1),record TEXT NOT NULL)`)
  }
  atomic(fn){
    this.db.exec('BEGIN IMMEDIATE')
    try {const result=fn();this.db.exec('COMMIT');return result}
    catch(error){this.db.exec('ROLLBACK');throw error}
  }
  row(){return this.db.prepare('SELECT * FROM room').get()}
  seat(row,owner){return row.host===owner?0:row.guest===owner?1:-1}
  create(id,owner,now){
    const invite=randomBytes(32).toString('base64url')
    return this.atomic(()=>{
      if(this.row()) return fail(409,'already created')
      this.db.prepare("INSERT INTO room VALUES(1,?,?,NULL,?,?,'waiting',?,?)")
        .run(id,owner,digest(id,invite),now+600000,version,JSON.stringify(initial()))
      return {status:201,id,invite,expiresAt:now+600000,seat:0}
    })
  }
  join(id,owner,token,now){
    return this.atomic(()=>{
      const r=this.row()
      if(!r || r.id!==id || r.phase!=='waiting' || r.host===owner || now>=r.expires ||
        typeof token!=='string' || !/^[A-Za-z0-9_-]{43}$/.test(token) || digest(id,token)!==r.invite) return fail(403,'invite unavailable')
      this.db.prepare("UPDATE room SET guest=?,invite=NULL,phase='active' WHERE slot=1").run(owner)
      return {status:200,id,seat:1}
    })
  }
  close(owner){
    return this.atomic(()=>{
      const r=this.row()
      if(!r || r.host!==owner) return fail(403,'host required')
      if(r.phase==='closed') return {status:200}
      if(r.phase!=='waiting') return fail(409,'already started')
      this.db.exec("UPDATE room SET phase='closed',invite=NULL WHERE slot=1")
      return {status:200}
    })
  }
  read(owner,after=0){
    const r=this.row()
    if(!r || this.seat(r,owner)<0) return fail(403,'seat required')
    const state=JSON.parse(r.state)
    if(!Number.isSafeInteger(after)||after<0||after>state.ply) return fail(400,'invalid cursor')
    const events=this.db.prepare('SELECT seq,seat,action FROM move WHERE seq>? ORDER BY seq').all(after)
    const terminal=this.db.prepare('SELECT record FROM terminal').get()
    return {status:200,id:r.id,seat:this.seat(r,owner),rules:r.rules,phase:r.phase,seq:state.ply,state,events,terminal:terminal?JSON.parse(terminal.record):null}
  }
  command(owner,input){
    return this.atomic(()=>{
      const r=this.row()
      if(!r || this.seat(r,owner)<0) return fail(403,'seat required')
      if(!input || Object.keys(input).sort().join(',')!=='action,commandId,expectedSeq') return fail(400,'invalid fields')
      const {action,commandId,expectedSeq}=input
      if(!actions.includes(action)||typeof commandId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(commandId)||
         !Number.isSafeInteger(expectedSeq)||expectedSeq<0) return fail(400,'invalid command')
      const seat=this.seat(r,owner)
      const prior=this.db.prepare('SELECT seq,action FROM move WHERE seat=? AND key=?').get(seat,commandId)
      if(prior) return prior.seq===expectedSeq+1 && prior.action===action ? {status:200,seq:prior.seq,commandId}:fail(409,'command ID conflict')
      if(r.phase!=='active') return fail(409,'duel inactive')
      if(r.rules!==version) return fail(503,'rules unavailable')
      const state=JSON.parse(r.state)
      if(expectedSeq!==state.ply) return {...fail(409,'stale sequence'),seq:state.ply}
      if(state.turn!==seat) return fail(403,'opponent turn')
      const next=advance(state,seat,action)
      this.db.prepare('INSERT INTO move VALUES(?,?,?,?)').run(next.ply,seat,commandId,action)
      const done=next.turn===null
      this.db.prepare('UPDATE room SET state=?,phase=? WHERE slot=1').run(JSON.stringify(next),done?'finished':'active')
      if(done){
        const knockout=next.hp[1-seat]===0
        const record={eventId:'private-duel-'+r.id,version:1,rules:r.rules,seq:next.ply,
          winnerSeat:knockout?seat:null,reason:knockout?'knockout':'turn-limit',rated:false}
        this.db.prepare('INSERT INTO terminal VALUES(1,?)').run(JSON.stringify(record))
      }
      return {status:200,seq:next.ply,commandId}
    })
  }
}

// Inject a private directory of per-match DBs. open(id,false) must never create.
export function privateDuels(env,open,now=Date.now){
  const withGuest=async(credential,fn)=>{
    const user=await authenticateGuest(env,credential)
    return user?fn(user.playerId):fail(401,'guest required')
  }
  function existing(credential,id,fn){
    return withGuest(credential,owner=>{
      const room=typeof id==='string' && uuid.test(id) && open(id,false)
      return room?fn(room,owner):fail(404,'unknown duel')
    })
  }
  return {
    create:credential=>withGuest(credential,owner=>{
      const id=randomUUID()
      return open(id,true).create(id,owner,now())
    }),
    join:(credential,id,invite)=>existing(credential,id,(room,p)=>room.join(id,p,invite,now())),
    close:(credential,id)=>existing(credential,id,(room,p)=>room.close(p)),
    command:(credential,id,input)=>existing(credential,id,(room,p)=>room.command(p,input)),
    read:(credential,id,after)=>existing(credential,id,(room,p)=>room.read(p,after))
  }
}
