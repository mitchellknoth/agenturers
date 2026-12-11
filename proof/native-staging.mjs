import assert from 'node:assert/strict'
import test from 'node:test'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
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
