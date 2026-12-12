import assert from 'node:assert/strict'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import worker from './worker.mjs'

const base = 'https://agenturers-grok.example'
const uri = 'ui://agenturers/encounter.html'
const mime = 'text/html;profile=mcp-app'
const html = '<!doctype html><title>Local encounter fixture</title>'
function fixture(asset = new Response(html, { headers: { 'content-type': 'text/html' } })) {
  return {
    ASSETS: {
      async fetch(req) {
        if (new URL(req.url).pathname === '/')
          return new Response('world fixture', { headers: { 'content-type': 'text/html' } })
        assert.equal(new URL(req.url).pathname, '/duel')
        return asset.clone()
      }
    }
  }
}

test('SDK client can discover, configure and read the same encounter as the fallback', async (t) => {
  const env = fixture()
  const transport = new StreamableHTTPClientTransport(new URL('/mcp', base), {
    fetch: (url, init) => worker.fetch(new Request(url, init), env)
  })
  const client = new Client({ name: 'grok-fixture', version: '1.0.0' })
  await client.connect(transport)
  t.after(() => client.close())
  assert.equal(transport.sessionId, undefined)
  const { tools } = await client.listTools()
  assert.deepEqual(
    tools.map((t) => t.name),
    ['play_agenturers', 'enter_world', 'inspect_world', 'act_in_world', 'view_world', 'watch_world', 'companion_turn', 'await_party_turn']
  )
  assert.equal(tools[0]._meta.ui.resourceUri, uri)
  for (const args of [
    { oath: 'guard' },
    { oath: 'mark', hero: 'Ash', counsel: 'Watch the gate.' },
    { oath: 'strike' }
  ]) {
    const result = await client.callTool({ name: tools[0].name, arguments: args })
    assert.deepEqual(result.structuredContent, args)
  }
  for (const args of [
    {},
    { oath: 'other' },
    { oath: 'guard', hero: 'x'.repeat(41) },
    { oath: 'guard', counsel: 'x'.repeat(241) }
  ]) {
    assert.equal((await client.callTool({ name: tools[0].name, arguments: args })).isError, true)
  }
  assert.equal((await client.listResources()).resources[0].uri, uri)
  const { contents } = await client.readResource({ uri })
  assert.equal(contents[0].mimeType, mime)
  assert.equal(contents[0].text, html)
  assert.equal(await (await worker.fetch(new Request(base), env)).text(), 'world fixture')
  assert.equal(
    (await client.readResource({ uri: 'ui://agenturers/world.html' })).contents[0].text,
    'world fixture'
  )
  await assert.rejects(client.readResource({ uri: 'ui://agenturers/missing' }))
})

test('MCP route rejects unsupported methods and untrusted browser origins', async () => {
  const url = base + '/mcp'
  assert.equal((await worker.fetch(new Request(url), fixture())).status, 405)
  assert.equal(
    (
      await worker.fetch(
        new Request(url, { method: 'POST', headers: { Origin: 'https://other.example' } }),
        fixture()
      )
    ).status,
    403
  )
})
