import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unstable_dev } from 'wrangler'

export async function startNativeWorker(t, script, config='match-server/wrangler.jsonc') {
  const state = await mkdtemp(join(tmpdir(), 'agenturers-workerd-'))
  let worker
  t.after(async () => {
    try { await worker?.stop() }
    finally { await rm(state, {recursive:true, force:true}) }
  })
  async function start() {
    worker = await unstable_dev(script, {
      config, local:true, persistTo:state, logLevel:'error',
      experimental:{disableExperimentalWarning:true, disableDevRegistry:true, watch:false}
    })
  }
  await start()
  return {
    stateDirectory:state,
    get origin() { return 'http://127.0.0.1:'+worker.port },
    async restart() {
      await worker.stop()
      worker = undefined
      await start()
    },
    request(path, method='GET', body, cookie) {
      return fetch(this.origin+path, {
        method, headers:{origin:this.origin, ...(cookie && {cookie})}, body:JSON.stringify(body)
      })
    }
  }
}
