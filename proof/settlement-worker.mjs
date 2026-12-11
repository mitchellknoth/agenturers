// Test-only entry point. Wrangler's regular config loads match-server/worker.mjs.
import worker, { MatchRoom as NativeRoom, Passport as NativePassport } from '../match-server/worker.mjs'

export class MatchRoom extends NativeRoom {
  pendingOutcomes() {
    return this.ctx.storage.sql.exec('SELECT id FROM outbox WHERE delivered=0').toArray().map(row => row.id)
  }
}

export class Passport extends NativePassport {
  async arm(phase) {
    await this.ctx.storage.put('phase', phase)
  }
  async release() {
    await this.ctx.storage.delete('phase')
  }
  async inspect() {
    return {
      attempts:await this.ctx.storage.get('attempts') ?? 0,
      held:await this.ctx.storage.get('held') ?? false,
      receipts:this.ctx.storage.sql.exec('SELECT outcomeId, awarded FROM receipts ORDER BY outcomeId').toArray()
    }
  }
  async settle(event) {
    const attempts = await this.ctx.storage.get('attempts') ?? 0
    await this.ctx.storage.put('attempts', attempts+1)
    const phase = await this.ctx.storage.get('phase')
    if (!phase) return super.settle(event)
    if (phase === 'after-credit') await super.settle(event)
    await this.ctx.storage.put('held', true)
    // Keep the real RPC outstanding while the test observes both objects.
    while (await this.ctx.storage.get('phase')) await scheduler.wait(100)
    await this.ctx.storage.put('held', false)
    throw new Error('proof: interrupted '+phase)
  }
}

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url)
    const control = /^\/proof\/(before-credit|after-credit|release|inspect|pending)\/([0-9a-f-]{36})$/.exec(pathname)
    if (!control) return worker.fetch(request, env)
    const [,operation,id] = control
    if (operation === 'pending') return Response.json(await env.MATCHES.getByName(id).pendingOutcomes())
    const passport = env.PASSPORTS.getByName(id)
    if (operation === 'inspect') return Response.json(await passport.inspect())
    if (operation === 'release') await passport.release()
    else await passport.arm(operation)
    return new Response(null, {status:204})
  }
}
