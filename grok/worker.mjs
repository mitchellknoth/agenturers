import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

import { browserWorld, registerWorld } from './world-api.mjs'
export { WorldRoom } from './world.mjs'

const cardUri = 'ui://agenturers/encounter.html'
const mimeType = 'text/html;profile=mcp-app'
const encounter = z.strictObject({
  oath: z.enum(['strike', 'guard', 'mark']).describe('Choose an opening oath for the encounter.'),
  hero: z.string().trim().min(1).max(40).optional().describe('A short hero name.'),
  counsel: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .optional()
    .describe('A short piece of tactical advice.')
})

function createServer(env, origin) {
  const server = new McpServer({ name: 'agenturers-grok', version: '1.0.0' })
  server.registerTool(
    'play_agenturers',
    {
      title: 'Play Agenturers',
      description: 'Open a playable dark fantasy encounter with the chosen oath.',
      inputSchema: encounter,
      outputSchema: encounter,
      annotations: { readOnlyHint: true, openWorldHint: false },
      _meta: { ui: { resourceUri: cardUri } }
    },
    (settings) => ({
      structuredContent: settings,
      content: [{ type: 'text', text: JSON.stringify(settings) }]
    })
  )
  const worldUri = registerWorld(server, env, origin)
  for (const [title, uri, path] of [
    ['Agenturers encounter', cardUri, '/duel'],
    ['Agenturers world', worldUri, '/']
  ]) {
    server.registerResource(title, uri, { mimeType }, async () => {
      const response = await env.ASSETS.fetch(new Request(new URL(path, origin)))
      if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html')) {
        throw new McpError(ErrorCode.InternalError, 'The game HTML is unavailable.')
      }
      return { contents: [{ uri, mimeType, text: await response.text() }] }
    })
  }
  return server
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/world/')) return browserWorld(request, env, url)
    if (url.pathname !== '/mcp') return env.ASSETS.fetch(request)
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } })
    }
    const origin = request.headers.get('origin')
    if (origin && origin !== url.origin && origin !== 'https://grok.com') {
      return new Response(null, { status: 403 })
    }

    // No sessions or server-initiated streams. A new transport handles each POST.
    const server = createServer(env, url.origin)
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: 65536
    })
    await server.connect(transport)
    try {
      return await transport.handleRequest(request)
    } finally {
      await server.close()
    }
  }
}
