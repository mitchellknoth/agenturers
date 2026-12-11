import { DurableObject } from 'cloudflare:workers'
import { Match } from './match.mjs'
export { default } from './ingress.mjs'
export { Passport } from '../passport-server/durable-object.mjs'

export class MatchRoom extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env)
    this.match=new Match((sql,...args)=>ctx.storage.sql.exec(sql,...args).toArray(),
      fn=>ctx.storage.transactionSync(fn))
  }
  create(id,owner,roster,pin,card){return this.match.create(id,owner,roster,pin,card)}
  read(owner,after){return this.match.read(owner,after)}
  async command(owner,input){
    // Arm before applying. A crash at any later instruction leaves a wakeup.
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now()+5000)
    return this.match.command(owner,input)
  }
  async alarm(){
    const [event]=this.match.pending()
    if(!event) return
    await this.ctx.storage.setAlarm(Date.now()+60000)
    const receipt=await this.env.PASSPORTS.getByName(event.owner).settle(event.body)
    if(receipt?.outcomeId===event.body.outcomeId) this.match.ack(event.body.outcomeId)
  }
}
