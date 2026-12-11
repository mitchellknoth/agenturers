import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const fromRepo = path => pathToFileURL(resolve(path))
const { startNativeWorker } = await import(fromRepo('proof/native-worker.mjs'))
const { measure } = await import(fromRepo('proof/c3-load.mjs'))
const saved = JSON.parse(await readFile(fromRepo('proof/c3-pilot/run.json')))
const floors = Object.fromEntries(Object.entries(saved.requests).map(([kind,row])=>[kind,Math.ceil(row.p99Ms)]))
process.env.WRANGLER_SEND_METRICS='false'
for (const [matches,width,cap] of [[9,9,9],[10,10,10],[11,11,11],[22,11,11]]) {
  const cleanup=[]
  const worker=await startNativeWorker({after:fn=>cleanup.push(fn)})
  const nativeFetch=globalThis.fetch
  try {
    assert.equal(new URL(worker.origin).hostname,'127.0.0.1')
    globalThis.fetch=async (url,options)=>{
      const route=new URL(url)
      assert.equal(route.origin,worker.origin)
      const path=route.pathname
      const kind=path==='/guest'?'guest':path==='/cards'?'card':path==='/matches'?'create':
        path==='/passport'?'background':path.endsWith('/commands')?'command':'finalBoard'
      const due=performance.now()+floors[kind]
      const response=await nativeFetch(url,options)
      while (performance.now()<due) await delay(Math.max(1,Math.ceil(due-performance.now())))
      return response
    }
    const report=await measure({origin:worker.origin,region:'timed-loopback',matches,rate:11,waveSize:width,
      maxInFlight:cap,background:true,state:worker.stateDirectory})
    await writeFile(new URL('shape-'+matches+'.json',import.meta.url),JSON.stringify({floors,report},null,2)+'\n')
    console.log(JSON.stringify({matches,width,cap,skips:report.load.notStarted,failures:report.load.failureKinds,
      coverage:report.dispatch.inWindow,accepted:report.load.accepted,finished:report.completedMatches,
      receipts:report.settlement.final,peak:report.load.peakInFlight,acceptance:report.acceptance}))
  } finally {
    globalThis.fetch=nativeFetch
    for(const fn of cleanup.reverse()) await fn()
  }
}
