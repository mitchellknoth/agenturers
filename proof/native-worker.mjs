import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unstable_dev } from 'wrangler'

export async function startNativeWorker(t, script, config='match-server/wrangler.jsonc') {
  const state = await mkdtemp(join(tmpdir(), 'agenturers-workerd-'))
  let stateDirectory = state
  let worker
  async function stop() {
    await worker?.stop()
    worker = undefined
  }
  t.after(async () => {
    try { await stop() }
    finally { await rm(state, {recursive:true, force:true}) }
  })
  async function start() {
    worker = await unstable_dev(script, {
      config, local:true, persistTo:stateDirectory, logLevel:'error',
      experimental:{disableExperimentalWarning:true, disableDevRegistry:true, watch:false}
    })
  }
  await start()
  return {
    get stateDirectory() { return stateDirectory },
    stop,
    get origin() { return 'http://127.0.0.1:'+worker.port },
    async restart(options = {}) {
      await stop()
      config = options.config ?? config
      stateDirectory = options.stateDirectory ?? stateDirectory
      await start()
    },
    request(path, method='GET', body, cookie) {
      return fetch(this.origin+path, {
        method, headers:{origin:this.origin, ...(cookie && {cookie})}, body:JSON.stringify(body)
      })
    }
  }
}
