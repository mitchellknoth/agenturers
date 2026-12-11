import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { initial as initialBoard, transition } from '../match-server/rules.mjs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import test from 'node:test'
import { unstable_dev } from 'wrangler'

// The relay observes the committed HTTP receipt independently of the caller.
async function loseMoveReply(url, cookie, command) {
  let upstreamError
  let upstreamReceipt
  const relay = createServer(async (incoming, outgoing) => {
    try {
      const response = await fetch(url, {
        method:'POST', headers:{cookie, origin:new URL(url).origin},
        body:incoming, duplex:'half'
      })
      assert.equal(response.status, 200)
      upstreamReceipt = await response.json()
      outgoing.destroy()
    } catch (error) {
      upstreamError = error
      outgoing.destroy()
    }
  })
  relay.listen(0, '127.0.0.1')
  await once(relay, 'listening')
  try {
    await assert.rejects(fetch('http://127.0.0.1:'+relay.address().port, {
      method:'POST', body:JSON.stringify(command)
    }), {name:'TypeError'}, 'client loses the response')
    if (upstreamError) throw upstreamError
    assert.deepEqual(upstreamReceipt, {status:200, seq:1, commandId:command.commandId})
    return upstreamReceipt
  } finally {
    relay.closeAllConnections()
    await new Promise(resolve => relay.close(resolve))
  }
}

test('workerd recovers a lost move receipt after restart, replays the board and settles a win', {timeout: 90_000}, async t => {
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
  async function request(path, method='GET', body, credential=cookie) {
    const origin = 'http://127.0.0.1:'+worker.port
    return fetch(origin+path, {
      method, headers:{origin, ...(credential && {cookie:credential})}, body:JSON.stringify(body)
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
  const command = {expectedSeq:0, action:'mark', commandId:'move-0'}
  const commands = path+'/commands'
  const receipt = await loseMoveReply('http://127.0.0.1:'+worker.port+commands, cookie, command)
  const snapshot = await json(path)
  assert.deepEqual(snapshot.events, [{seq:1, action:'mark'}])

  await worker.stop()
  worker = undefined
  await start()
  assert.deepEqual(await json(path), snapshot, 'committed move survives before the retry')
  assert.deepEqual(await json(commands, 'POST', command), receipt)
  const restored = await json(path+'?after=0')
  assert.deepEqual(restored, snapshot)
  assert.equal(restored.seq, 1)
  assert.equal(restored.version, 'hollow-meridian-v1')
  assert.equal(restored.pin, null, 'public matches use casual rules')
  const replayed = restored.events.reduce((board, event) =>
    transition(board, event.action, command.commandId, restored.pin), initialBoard(restored.pin))
  assert.deepEqual(replayed, restored.state)
  assert.deepEqual((await json(path+'?after=1')).events, [])

  async function rejected(input, status, error) {
    const response = await request(commands, 'POST', input)
    assert.equal(response.status, status)
    assert.equal((await response.json()).error, error)
    assert.deepEqual(await json(path), restored)
  }
  await rejected({...command, action:'guard'}, 409, 'commandId reused')
  await rejected({...command, expectedSeq:1}, 409, 'commandId reused')
  await rejected({...command, commandId:'stale'}, 409, 'sequence mismatch')

  const other = await request('/guest', 'POST')
  assert.equal(other.status, 201)
  const otherCookie = other.headers.get('set-cookie').split(';')[0]
  for (const input of [command, {commandId:'other', expectedSeq:1, action:'strike'}]) {
    const response = await request(commands, 'POST', input, otherCookie)
    assert.equal(response.status, 403)
    assert.deepEqual(await json(path), restored)
  }
  assert.equal((await request(path, 'GET', undefined, otherCookie)).status, 403)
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
