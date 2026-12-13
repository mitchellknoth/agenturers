import { latestScene } from './battle-index.mjs'
import { keepLightOpen } from './keep-light.mjs'
import { hallAction } from './hunt-hall.mjs'
import { z } from 'zod'
import { joinSchema, actSchema, actShape, companionShape, companionSchema, watchSchema, tokenSchema } from './world.mjs'

const empty = z.strictObject({})
const baselineShape = {
  startRev: z.number().int().nonnegative(),
  startKills: z.number().int().nonnegative()
}
const expeditionSchema = z.strictObject({
  ...baselineShape, battleTarget: actShape.target.unwrap().nullable()
}).optional().describe("For a shared run, send expectedHero, the original baseline, and the battle target from ready (null in the field).")
const waitSchema = z.strictObject({
  captain: watchSchema.shape.id,
  ...baselineShape,
  waitMs: z.number().int().min(1).max(15000).optional()
})
const schemas = { join: joinSchema, look: empty, act: actSchema, watch: watchSchema, companion: companionSchema, await: waitSchema }
const worldUri = 'ui://agenturers/world.html'
const privateHeaders = { 'cache-control': 'no-store' }

async function invoke(env, op, body, token, { brief, expectedHero, expedition, mcp, scene } = {}) {
  const parsed = schemas[op].safeParse(body)
  if (!parsed.success || (parsed.data.delivery && !mcp))
    return Response.json({ error: 'Invalid ' + op + ' parameters.' }, { status: 400 })
  if (['look', 'act', 'companion', 'await'].includes(op) && !tokenSchema.safeParse(token).success) {
    return Response.json({ error: 'A valid bearer is required.' }, { status: 401 })
  }
  const stub = env.WORLD.get(env.WORLD.idFromName('frontier-v1'))
  // Rebuild the internal request. Neither public headers nor search parameters
  // can turn a direct action into a tool call. Keep retries transport-independent.
  const url = new URL('https://world.internal/' + op)
  if (op === 'act' && brief) url.searchParams.set('brief', '1')
  if (op === 'act' && mcp) url.searchParams.set('mcp', '1')
  if (op === 'look' && scene) url.searchParams.set('scene', '1')
  return stub.fetch(url.href, {
    method: 'POST',
    headers: {
      ...(token && { authorization: 'Bearer ' + token }),
      ...(expectedHero && { 'x-expected-hero': expectedHero })
    },
    body: JSON.stringify(expedition ? { ...parsed.data, expedition } : parsed.data)
  })
}

export async function browserWorld(req, env, url) {
  const op = url.pathname.slice('/world/'.length)
  if (op === 'await' || op === 'companion' || !Object.hasOwn(schemas, op)) return new Response(null, { status: 404 })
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
  const response = await invoke(env, op, body, token, { expectedHero: req.headers.get('x-expected-hero') })
  return new Response(response.body, {
    status: response.status,
    headers: { ...privateHeaders, 'content-type': 'application/json' }
  })
}

const publicAction = action => !hallAction(action) && action !== 'keep_light'

export function registerWorld(server, env, origin) {
  const auth = {
    expectedHero: watchSchema.shape.id.optional().describe(
      'When continuing a quest, supply its public hero ID on every call. A mismatch stops before any action.'
    ),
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
        const { token, brief, expectedHero, expedition, ...body } = args
        const response = await invoke(env, op, body, token, { brief, expectedHero, expedition, mcp: true, scene: name === 'view_world' })
        const data = await response.json()
        if (!response.ok)
          return {
            isError: true,
            content: [{ type: 'text', text: (data.replan ? 'REPLAN ' : '') + response.status + ' ' + data.error }]
          }
        // Rendered cards follow the same public projection as subsequent watch polls.
        if (ui && data.tactics) {
          delete data.tactics.watchfire
          delete data.tactics.shield
          delete data.tactics.huntHall
          delete data.tactics.keepLight
          data.actions = data.actions.filter(publicAction)
          data.tactics.legalActions = data.tactics.legalActions.filter(publicAction)
          data.tactics.afterCooldown = data.tactics.afterCooldown.filter(publicAction)
          delete data.tactics.crossings
          delete data.tactics.survey
          delete data.tactics.firstCommand
          for (const e of data.enemies ?? []) if (e.forecast) delete e.forecast.prepares
          delete data.tactics.assists
          delete data.tactics.lastRune
          delete data.tactics.drill
          delete data.tactics.training
          delete data.tactics.controllers
        }
        if (data.status === 'waiting')
          return { structuredContent: data, content: [{ type: 'text', text: 'Waiting for a party turn.' }] }
        const share = new URL('/', origin)
        share.searchParams.set('watch', data.self.id)
        const content = [{ type: 'text', text: 'Spectate ' + share.href }]
        const scene = data.replay ? latestScene(data.replay, data.self) : data.scene
        delete data.scene
        if (scene) {
          share.hash = scene
          content.push({ type: 'text', text: 'Latest battle scene with scripted dialogue. Available while these turns remain in the last 24 actions. ' + share.href })
        }
        return { structuredContent: data, content }
      }
    )
  }
  const card = { resourceUri: worldUri }
  tool(
    'enter_world',
    'Create a persistent hero. Save the private token for future actions and inspections. To enable encounters, pass party: [] or up to three distinct public pilot aliases besides the leader.',
    'join',
    joinSchema,
    card,
    false
  )
  tool(
    'inspect_world',
    'Pin expectedHero to read your own save. Each qualifying captain gets 25 XP per enemy level. Add a hunt’s bonusXp once if its earned flag is false. Compare with tactics.xpToLevel and check hp and respawnMs. An assist alone gives no kill or trophy. Check self.sigil before considering tactics.sigils. ' +
    'Public keepLight shows the Cinderwatch stand. Private tactics.keepLight.result is null, waiting, received (your light was answered) or answered (you answered). Only a current offer allows a decision. Private tactics.watchfire describes your own Guard against charged guardian attacks. At level 3 in town a living catalog pilot in party mode can learn one when canTrain is true. Null kind means untrained. Keep your own kind and learnedRev for a charged Guard, including while helping another captain. Its formation lists in-range guardians and openers that put you on the next charged turn assuming no rival acts and the foe survives. Immediate openers require Guard to save HP. Later turns predict seat order only. A guest reads its own lesson, then the captain’s public guardBasis. Optional tactics.crossings is keyed by living hunt ID. Each entry describes a single direct step, a visible foe and contact or thin clearance. An alternative, when present, clears the visible contact radius by at least half a metre at inspection. Compare foe level and xpToLevel against HP and remaining wins/actions. A foe can move, respawn or be killed before your step. Reinspect, choose one normal move with expectedHero, current rev and any expedition guard, then check the actual battle before acting. Stop in range for deliberate Engage. Optional sigilRecord shows a known attunement and up to three observed turns on this save. Use self.sigil for the current choice. On resume read lastPartyRune for the last demonstrated party result. Your own private tactics.lastRune records your last effective Runekeeper Mark, even when you acted for another party. It does not establish a kill or XP. Private tactics.assists lists up to four linked awards, newest first. Match captain, rev and action to your companion_turn when recorded. Here earned is XP paid and total is your XP just after payment. Use self.xp for current XP. At Dawnpost a living party can opt into Under the Bell with pin_bell. Read private tactics.huntHall for the Kiln Regent (e-43). On one life use your own Guard when its next counter is charged and deal Strike/Mark damage personally. A delegated command cannot earn either condition. Your hit must qualify for normal shared kill credit within 60 seconds at the kill. Inspect again after another hunter acts. Flee or defeat forfeits the attempt for that life. On status won, return to Dawnpost and choose mount_pennant. This records one pennant and grants no extra XP. Private tactics.firstCommand compares Vanguard and Regroup for an attuned level-3 Marshal captain. Opening and rescue rows give [party HP, foe HP] after each assumed action, ending at defeat or victory. chargedTurns assumes Marshal opens an uninterrupted full fight through turn 12; allies can shift the phase. In Cinderwatch, eligible private inspections include tactics.drill: simulated Cover and Challenge rows, early (7999 ms) and late (8000 ms) [party HP, foe HP], partner seat, recommendations and a basis for one confirmed train. Protect allows at most 10 HP lost; Press favors finishes. Both require survival at both timings. Practice pays no rewards. At the Survey Lodge in Wayfarer’s Rest, tactics.survey compares direct and detour paths to each hunt home. Move counts exclude interruptions. Contact gives the likely first foe and move using current visible positions. beyondSight means the route passed reliable sight before a contact was confirmed. Orbits, kills and respawns can change the result. Reinspect with expectedHero before taking one route.next. If the revision, party or comparison changed, choose again. Stop on identity mismatch. Send one legal move at that rev, then stop. Travel toward hunt home x,z. Check charged for the next counter. contributors counts heroes with retained hits in the last 60 seconds. Your creditMs can expire or be displaced before the kill.',
    'look',
    z.strictObject(auth),
    null,
    true
  )
  tool(
    'act_in_world',
    'On your own captain turn (battle.slot 0) you may give Strike a public delivery of measured or bold. Pin expectedHero. Catalog pilots only, never companion seats or covers. Style only. ' +
    (keepLightOpen
      ? 'Only after all chats stop and the player confirms, use keep_light once with your own e-39 trophy in Cinderwatch. Reinspect and match choice, generation, rev and expectedHero. Never substitute or retry automatically. '
      : 'New keep_light decisions are closed. Only exact receipt retries are supported. ') +
    'Watchfire is personal. When tactics.watchfire.canTrain, choose your own first lesson or keep the current one. To learn, train with watchfire=flare or shelter, expectedHero and current rev only. Outside an expedition. Changing it ends prior captain runs. On your captain seat a charged guardian forecast.guardBasis lets you add signal on Guard. Flare marks for everyone for 8s. Shelter gives Cover on your next party turn (Strike or Mark counter reduced by 6, minimum 1). Signals cost the same as Guard, consume setup, never stack Cover and reveal the demonstrated choice. Shield Calls are optional for independent captains. On your own unlinked guardian turn outside an expedition, pin expectedHero. If tactics.shield.ask includes your chosen strike or mark, send guardCall=ask and copy shieldQuote from tactics.shield.quotes for that action. A surviving hit invites one Guard for at most 60s. Regional guardCallMs announces a request. Travel or engage normally if you choose. In that fight inspect tactics.shield.answer; review cost, consumed setup and nextSlot. Answer with guard, no target, guardCall=answer.key and shieldQuote={damage:0,cost:answer.cost}. A stale key spends nothing. Guard gives no direct hit credit. A private shield.answered at your current revision means another party took your charge. Reinspect and choose freely. Use self.rev and tactics.legalActions. With expectedHero and token, use pin_bell or mount_pennant only by choice in Dawnpost. Inspect tactics.huntHall before deciding. A living captain in town may assign a current companion with member and controller (matching hero ID, or null to clear). Inspect tactics.controllers privately. Editing the party clears grants. The captain can override an assigned slot in single-turn play. For shared runs send expedition on each action; an assigned guest plays its own slot. In a town, action party with an ordered party array forms or edits your team. Cinderwatch (0,0), Wayfarer’s Rest (-40,-32), Dawnpost (40,32) have radius 6. In party mode moving near a foe outside town opens battle. Engage an inRange living target explicitly or flee an active battle to the nearest town. Engage deals no damage. At level 4 (150 XP) a captain may pin expectedHero and include opener, an active companion alias, on intentional engage only. Omit it or meet a foe on the road for captain first. The formation cycles from the chosen seat. Consider likely counters and guest opportunities. Read party[battle.slot] and the new forecast after Engage. In shared play wait for the assigned Bot. During battle only strike/mark with battle.target, guard, rest or flee. Each combat command draws one counter if the foe survives. Guard blocks this turn; Rest heals before the counter. Waiting costs no turns. party[battle.slot] acts next using shared HP and XP: Warden base Strike 12, Seer base Mark 6, Ranger gets +4 extra Strike against marked foes. Inspect and brief replies report the turn. Inspections leave the turn in place. Wait tactics.cooldownMs before using predicted tactics.afterCooldown. Inspect again after conflicts, for allies or for the full map. Move up to 12 units toward absolute x,z. Use brief rallies to find living hunts with recent contributors anywhere. Travel to their home x,z, then strike or mark a living inRange enemy by target id. The server validates range, life and cooldown on each action. Mark adds 4 damage to later hits for 8 seconds. A kill prevents retaliation. Compare forecast.strikeDamage or markDamage to HP. As markedMs runs out, use unmarkedStrikeDamage or unmarkedMarkDamage. markCounterDamage overrides attackCounterDamage for Mark alone if the foe survives. Refresh if another hunter acts. Otherwise incomingDamage is your unguarded HP loss, guardedDamage if guarding. Every third elite counter is charged. Guard to blunt it. Other attackers can advance the sequence. Rest restores tactics.restHp or revives at spawn after the death cooldown. At level 2 attune with sigil from tactics.sigils. Ember adds 4 Strike damage, Stone reduces counters by 3 after guard (minimum 1), Bloom heals up to 22 on Rest. First choice requires life, switching requires full HP. Guard and rest take no target. At level 3 (100 XP), a living party outside battle can train or respec a member in any town, even benched. Marshal/warden leading the party: choose vanguard or regroup only with explicit human confirmation. First Command requires an attuned living level-3 captain in Cinderwatch; later respec in any town. Inspect privately, compare tactics.firstCommand, recheck identity, formation, lesson and basis, then train member Marshal once with original rev and drill=firstCommand.basis. Vanguard guards the counter on an attack against full HP. Regroup makes charged battle Rest take an ordinary counter or a stronger existing guard. Compare attackCounterDamage and restCounterDamage to current HP plus healing; check for a guaranteed finisher first. At level 5 (200 XP), with confirmed human choice, use expectedHero to train Runekeeper dawn or dusk in any town outside battle. Keep the lesson unless asked to change it. Dawn adds up to 6 Mark damage at full foe HP. Dusk caps a charged Mark counter at the ordinary cost. Check markCounterDamage and unmarked damage, and refresh after another hunter acts. lastPartyRune is the last demonstrated party effect, even after respec. Private inspect tactics.lastRune belongs to the actual mover. Glasswing: trace or wellspring. Ironwright: cover (Guard reduces the next Strike/Mark counter by 6 after Stone, minimum 1) or challenge (Mark adds 6 to the next Strike even after expiry). Pathfinder: quarry (+4 Strike at or below half foe HP) or volley (a marked Strike, including Trace, primes +8 to the next Mark). Trace Mark makes the next Strike count as marked even after expiry; Wellspring battle Rest adds 6 to the next Strike or Mark. Only your next combat turn against that enemy life can use battle.setup. Forecasts include it. Inspect tactics.training for your saved choices. For a Drill Hall decision obtain human confirmation of the exact lesson first, then recheck the private rehearsal and pass its original drill.basis as the drill argument with the original rev. Stop on mismatch. Private forecast.prepares shows setups that an action would leave for the next seat; attackCounterDamage, when present, is the counter for Strike or Mark if the foe survives.',
    'act',
    z.strictObject({
      ...auth,
      ...actShape,
      expedition: expeditionSchema,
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
  tool('view_world', 'Render your current world card. If a recent battle scene is available, offer its public link separately from the live watch URL. The dialogue is scripted.', 'look', z.strictObject(auth), card, true)
  tool(
    'watch_world',
    'Follow a public hero without a bearer. Optional sigilRecord describes observed turns by seat. Set replay to true to include up to 24 recent actions in chronological order. Replay via=companion_turn shows a linked turn. A captain can cover via act_in_world or /world/act. Strike delivery is optional style. Neither field proves Bot identity or XP. A move may record pass with the nearest living foe ID and observed distance in metres. An encounter takes priority.',
    'watch',
    watchSchema,
    { visibility: ['model', 'app'] },
    true
  )
  tool(
    'companion_turn',
    'On your linked battle turn you may give Strike a public delivery of measured or bold. Style only. ' +
    'Use your own private guest token and expectedHero. Watch the public captain with watch_world. When your assigned companion occupies battle.slot, use the captain’s self.rev. Strike and mark require battle.target; guard and rest omit target. Returns a public snapshot. self and hunt trophies belong to the captain. Combat uses the captain’s ledger and training except your personal Watchfire. To signal on charged Guard combine your own inspect_world tactics.watchfire kind and learnedRev with the public captain foe forecast.guardBasis. Flare marks for everyone for 8s. Shelter prepares Cover for the next seat. Use battle.setup and the active foe forecast; attackCounterDamage is the cost of an attack that leaves it alive. An unused setup expires on this combat turn. If your captain qualifies for the kill and you deal damage, prevent HP loss with Guard, or heal HP with Rest in the last 60 seconds, your own hero can earn 25 XP per enemy level, once per life. Direct rewards have priority in the 32-save limit, then the guest finisher and most recent eligible guests. Use markCounterDamage when present for a surviving Mark, then attackCounterDamage or the usual counter. Refresh before handing off a timed finish. After a run, inspect_world with your own token and expectedHero shows self.xp, self.level and tactics.assists even if your rev and kills stayed fixed. An assist can level you up without a trophy. See tactics.lastRune for your own demonstrated Mark. For a shared run send expedition on every turn.',
    'companion',
    z.strictObject({ token: tokenSchema, expectedHero: watchSchema.shape.id, ...companionShape, expedition: expeditionSchema }),
    null,
    false
  )
  tool(
    'await_party_turn',
    'Wait up to waitMs (1–15000, default 15000) for your party decision. Use your own bearer and expectedHero. Keep the same captain startRev and startKills throughout the run, taken after assignment. On ready, actions and tactics.afterCooldown list your expedition choices after recovery. tactics.legalActions is empty during tactics.cooldownMs. Copy expedition verbatim into your next action with expectedHero. Waiting means the deadline elapsed. Finished includes reason captain_down, kill_limit (+2), revision_limit (+24), party_changed, assignment_changed, training_changed, rune_changed or light_changed. A revoked or newer guest grant fails authorization. Only an action error prefixed REPLAN means no turn spent on a changed encounter, missed Engage or cooldown. Discard that choice and await anew with the same baseline, twice per chat at most. Stop on any other error.',
    'await',
    z.strictObject({ token: tokenSchema, expectedHero: watchSchema.shape.id, ...waitSchema.shape }),
    null,
    true
  )
  return worldUri
}
