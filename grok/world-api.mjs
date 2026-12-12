import { z } from 'zod'
import { joinSchema, actSchema, actShape, watchSchema, tokenSchema } from './world.mjs'

const empty = z.strictObject({})
const schemas = { join: joinSchema, look: empty, act: actSchema, watch: watchSchema }
const worldUri = 'ui://agenturers/world.html'
const privateHeaders = { 'cache-control': 'no-store' }

async function invoke(env, op, body, token) {
  const parsed = schemas[op].safeParse(body)
  if (!parsed.success)
    return Response.json({ error: 'Invalid ' + op + ' parameters.' }, { status: 400 })
  if (['look', 'act'].includes(op) && !tokenSchema.safeParse(token).success) {
    return Response.json({ error: 'A valid bearer is required.' }, { status: 401 })
  }
  const stub = env.WORLD.get(env.WORLD.idFromName('frontier-v1'))
  return stub.fetch('https://world.internal/' + op, {
    method: 'POST',
    headers: token ? { authorization: 'Bearer ' + token } : {},
    body: JSON.stringify(parsed.data)
  })
}

export async function browserWorld(req, env, url) {
  const op = url.pathname.slice('/world/'.length)
  if (!Object.hasOwn(schemas, op)) return new Response(null, { status: 404 })
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  const origin = req.headers.get('origin')
  if (origin && origin !== url.origin) return new Response(null, { status: 403 })
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return new Response(null, { status: 415 })
  const reader = req.body?.getReader()
  if (!reader) return new Response(null, { status: 400 })
  const chunks = []
  let size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.length
    if (size > 2048) {
      await reader.cancel()
      return new Response(null, { status: 413 })
    }
    chunks.push(value)
  }
  let body
  try {
    body = JSON.parse(await new Blob(chunks).text())
  } catch {
    return new Response(null, { status: 400 })
  }
  const token = /^Bearer ([0-9a-f]{64})$/i.exec(req.headers.get('authorization') || '')?.[1]
  const response = await invoke(env, op, body, token)
  return new Response(response.body, {
    status: response.status,
    headers: { ...privateHeaders, 'content-type': 'application/json' }
  })
}

// Keep cards and inspections complete. For a sequence of Bot actions the
// next decision needs local threats and current effects, not the event log.
export function actionBrief({ self, players, enemies, tactics, hunts }, target) {
  const nearest = enemies
    .filter((e) => e.hp)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 2)
  const guardians = new Set(hunts.map((h) => h.id))
  return {
    self,
    tactics,
    enemies: enemies.filter(
      (e) => e.inRange || e.id === target || guardians.has(e.id) || nearest.includes(e)
    ),
    rallies: hunts
      .filter((h) => h.hp > 0 && h.contributors > 0)
      .map(({ id, x, z, hp, contributors, creditMs, charged }) => ({
        id,
        x,
        z,
        hp,
        contributors,
        creditMs,
        charged
      })),
    nearbyPlayers: players.length,
    trophies: hunts.filter((h) => h.earned).map((h) => h.id)
  }
}

export function registerWorld(server, env, origin) {
  const auth = {
    token: tokenSchema.describe(
      'Private bearer from enter_world. Keep it out of messages and share links.'
    )
  }
  function tool(name, description, op, schema, ui, readOnlyHint) {
    server.registerTool(
      name,
      {
        description,
        inputSchema: schema,
        annotations: { readOnlyHint },
        ...(ui ? { _meta: { ui } } : {})
      },
      async (args) => {
        const { token, brief, ...body } = args
        const response = await invoke(env, op, body, token)
        const data = await response.json()
        if (!response.ok)
          return {
            isError: true,
            content: [{ type: 'text', text: response.status + ' ' + data.error }]
          }
        const share = new URL('/', origin)
        share.searchParams.set('watch', data.self.id)
        return {
          structuredContent: brief ? actionBrief(data, body.target) : data,
          content: [{ type: 'text', text: 'Spectate ' + share.href }]
        }
      }
    )
  }
  const card = { resourceUri: worldUri }
  tool(
    'enter_world',
    'Create a persistent hero. Save the private token for future actions and inspections.',
    'join',
    joinSchema,
    card,
    false
  )
  tool(
    'inspect_world',
    'Inspect hero tactics, nearby enemies, and regional hunts. All eight hunts show current hp, maxHp, respawnMs, and whether the next counter is charged. Travel toward home x,z. contributors counts heroes with a retained hit in the last 60 seconds, including you if eligible. creditMs is your remaining window and can expire or be displaced before the kill. Eligible heroes share kill XP and each earn the trophy bonus once.',
    'look',
    z.strictObject(auth),
    null,
    true
  )
  tool(
    'act_in_world',
    'Use self.rev and tactics.legalActions. Wait tactics.cooldownMs before using predicted tactics.afterCooldown. Inspect again after conflicts, for allies or for the full map. Move up to 12 units toward absolute x,z. Use brief rallies to find living hunts with recent contributors anywhere. Travel to their home x,z, then strike or mark a living inRange enemy by target id. The server validates range, life and cooldown on each action. Mark adds 4 damage to later hits for 8 seconds. A kill prevents retaliation. Compare forecast.strikeDamage or markDamage to HP. As markedMs runs out, use unmarkedStrikeDamage or unmarkedMarkDamage. Otherwise incomingDamage is your unguarded HP loss, guardedDamage if guarding. Every third elite counter is charged. Guard to blunt it. Other attackers can advance the sequence. Rest restores tactics.restHp or revives at spawn after the death cooldown. At level 2 attune with sigil from tactics.sigils. Ember adds 4 Strike damage, Stone reduces counters by 3 after guard (minimum 1), Bloom heals up to 22 on Rest. First choice requires life, switching requires full HP. Guard and rest take no target.',
    'act',
    z.strictObject({
      ...auth,
      ...actShape,
      brief: z
        .boolean()
        .optional()
        .describe(
          'Short reply with hero, tactics, trophy IDs, nearby player count, target, in-range foes, visible guardians, two nearest living foes, and global active hunt rallies.'
        )
    }),
    null,
    false
  )
  tool('view_world', 'Render your current world card.', 'look', z.strictObject(auth), card, true)
  tool(
    'watch_world',
    'Follow a public hero without a bearer. Set replay to true to include up to 24 recent actions in chronological order.',
    'watch',
    watchSchema,
    { visibility: ['app'] },
    true
  )
  return worldUri
}
