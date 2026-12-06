import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import test from 'node:test'
import { unstable_dev } from 'wrangler'

test('workerd restores Match and Passport, then settles a win by alarm', {timeout: 90_000}, async t => {
  const state = await mkdtemp(join(tmpdir(), 'agenturers-workerd-'))
  let worker
  t.after(async () => {
    await worker?.stop()
    await rm(state, {recursive:true, force:true})
  })
  async function start() {
    worker = await unstable_dev(undefined, {
      config:'match-server/wrangler.jsonc', local:true, persistTo:state, logLevel:'error',
      experimental:{disableExperimentalWarning:true, disableDevRegistry:true, watch:false}
    })
  }
  let cookie
  async function request(path, method='GET', body) {
    const origin = 'http://127.0.0.1:'+worker.port
    return fetch(origin+path, {
      method, headers:{origin, ...(cookie && {cookie})}, body:JSON.stringify(body)
    })
  }
  async function json(path, method, body) {
    const response = await request(path, method, body)
    assert.equal(response.status, 200, path)
    return response.json()
  }

  await start()
  assert.equal((await request('/passport')).status, 401)
  assert.equal((await request('/guest', 'POST', {})).status, 400)
  const guest = await request('/guest','POST')
  assert.equal(guest.status, 201, 'issue guest through the Worker')
  cookie = guest.headers.get('set-cookie').split(';')[0]
  const initial = await guest.json()
  assert.equal((await request('/settle','POST',{})).status, 404)
  const match = await json('/matches','POST')
  const path = '/matches/'+match.matchId
  const move = (expectedSeq, action) => json(path+'/commands','POST',{
    expectedSeq, action, commandId:'move-'+expectedSeq
  })
  assert.deepEqual(await move(0,'mark'), {status:200, seq:1, commandId:'move-0'})
  const snapshot = await json(path)
  assert.deepEqual(snapshot.events, [{seq:1, action:'mark'}])

  await worker.stop()
  worker = undefined
  await start()
  assert.deepEqual(await json(path), snapshot)
  assert.deepEqual(await json('/passport'), initial)

  const remaining = ['strike','end','guard','strike','end','guard','strike','end','mark','strike']
  for (const [index, action] of remaining.entries()) await move(index+1, action)
  assert.equal((await json(path)).state.boss, 0)
  let progress
  const deadline = Date.now()+30_000
  do {
    progress = (await json('/passport')).progress
    if (progress.playerXp) break
    await delay(200)
  } while (Date.now() < deadline)
  assert.equal(progress.playerXp, 1, 'workerd alarm delivers the committed match result')
  assert.deepEqual(progress.copies, initial.progress.copies.map(copy => ({...copy, xp:1})))
  assert.deepEqual(progress.badges.map(badge => badge.outcomeId), ['match-'+match.matchId])
})
