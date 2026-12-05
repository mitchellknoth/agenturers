import { DurableObject } from 'cloudflare:workers'
import { PassportStore } from './store.mjs'

export class Passport extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const storage = ctx.storage
    this.store = new PassportStore({
      exec: (sql, ...params) => storage.sql.exec(sql, ...params).toArray(),
      atomic: fn => storage.transactionSync(fn)
    })
  }
  initialize(digest, definitions) { return this.store.initialize(digest, definitions) }
  authenticate(digest) { return this.store.authenticate(digest) }
  settle(event) { return this.store.settle(event) }
}
