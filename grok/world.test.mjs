import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startNativeWorker } from '../proof/native-worker.mjs'

test('MCP heroes and browser spectators share durable PvE state across a runtime restart', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'frontier-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const config = JSON.parse(await readFile('grok/wrangler.jsonc', 'utf8'))
  config.main = resolve('grok/worker.mjs')
  config.assets.directory = dir
  const path = join(dir, 'wrangler.json')
  await writeFile(path, JSON.stringify(config))
  const worker = await startNativeWorker(t, config.main, path)
  function post(op, body, token, extra = {}) {
    return fetch(worker.origin + '/world/' + op, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: 'Bearer ' + token }),
        ...extra
      },
      body: JSON.stringify(body)
    })
  }
  const client = new Client({ name: 'local-world-proof', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', worker.origin)))
  t.after(() => client.close())
  const call = (name, args) => client.callTool({ name, arguments: args })
  const entry = await call('enter_world', { name: 'Echo', role: 'warden' })
  assert.ok(!entry.isError, JSON.stringify(entry.content))
  const { self, token } = entry.structuredContent
  assert.equal(self.rev, 0)
  assert.match(token, /^[a-f0-9]{64}$/)
  assert.ok(!JSON.stringify(entry.content).includes(token))
  assert.ok(entry.content[0].text.includes('?watch=' + self.id))
  const joined = await post('join', { name: 'Echo', role: 'ranger' })
  assert.equal(joined.status, 201)
  const ally = await joined.json()
  assert.notEqual(ally.token, token)
  assert.equal(ally.players[0].id, self.id)
  assert.equal((await post('look', {}, self.id)).status, 401)
  assert.equal((await post('act', { action: 'move', x: 101, z: 0, rev: 0 }, token)).status, 400)
  assert.equal(
    (await post('watch', { id: self.id }, null, { origin: 'https://outside.example' })).status,
    403
  )
  const mark = { action: 'mark', target: 'e-0', rev: 0 }
  const marked = await call('act_in_world', { ...mark, token })
  assert.equal(marked.structuredContent.self.rev, 1)
  const strike = { action: 'strike', target: 'e-0', rev: 0 }
  const simultaneous = await Promise.all([
    post('act', strike, ally.token),
    post('act', strike, ally.token)
  ])
  for (const response of simultaneous) assert.equal((await response.json()).self.rev, 1)
  const finish = { action: 'strike', rev: 1, target: 'e-0' }
  await delay(350)
  const won = await (await post('act', finish, token)).json()
  assert.equal(won.self.kills, 1)
  assert.equal(won.self.xp, 25)
  assert.equal(won.self.level, 1)
  assert.equal(won.players[0].xp, 25)
  assert.equal(won.enemies.find((e) => e.id === 'e-0').hp, 0)
  const watch = await call('watch_world', { id: self.id })
  assert.equal(watch.structuredContent.self.rev, 2)
  assert.ok(!JSON.stringify(watch).includes(token))
  assert.equal((await call('view_world', { token })).structuredContent.self.id, self.id)
  const ids = new Set([self.id, ally.self.id, ...won.enemies.map((e) => e.id)])
  assert.ok(won.events.length > 0 && won.events.every((e) => ids.has(e.actor) && ids.has(e.target)))
  await worker.restart()
  const replay = await (await post('act', finish, token)).json()
  assert.deepEqual(replay.self, won.self)
  assert.equal((await post('act', { ...finish, target: 'e-1' }, token)).status, 409)
  const spectated = await (await post('watch', { id: ally.self.id })).json()
  assert.equal(spectated.self.xp, 25)
  assert.ok(!('token' in spectated))
  await delay(350)
  const moved = await (await post('act', { action: 'move', x: 100, z: 0, rev: 2 }, token)).json()
  assert.equal(moved.self.x, 12)
})
