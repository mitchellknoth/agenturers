// npm run build:grok && node proof/first-sigil.mjs [./accept.mjs]
// Optional local default export receives { origin, id, replay, kill, attune }.
// Await the public watch at origin + '/?watch=' + id before the town respec.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { findScene, sceneRange } from '../grok/battle-index.mjs'
import { decisionBy } from '../grok/decisions.mjs'
import { startNativeWorker } from './native-worker.mjs'

const choices = ['ember', 'stone', 'bloom']

export async function runFirstSigil(sigil, callback) {
  assert.ok(choices.includes(sigil), 'Choose ember, stone or bloom')
  if (callback !== undefined) assert.equal(typeof callback, 'function')
  let cleanup, client
  try {
    const worker = await startNativeWorker(
      { after(fn) { cleanup = fn } }, 'grok/worker.mjs', 'grok/wrangler.jsonc'
    )
    async function connect() {
      const url = new URL('/mcp?world=v1', worker.origin)
      assert.equal(url.hostname, '127.0.0.1')
      client = new Client({ name: 'first-sigil', version: '1' })
      await client.connect(new StreamableHTTPClientTransport(url))
    }
    async function call(name, args, { conflict = false, scene = '' } = {}) {
      const result = await client.callTool({ name, arguments: args })
      if (conflict) {
        assert.ok(result.isError && result.content[0].text.startsWith('409 '))
        return
      }
      assert.ok(!result.isError, [sigil, name, args.action, args.rev].join(' '))
      const data = result.structuredContent
      // A companion action returns the captain's live link. Private inspection
      // and ordinary turns don't load the history needed for a chapter.
      const owner = args.captain ?? args.id ?? args.expectedHero ?? data.self.id
      const live = worker.origin + '/?watch=' + owner
      const content = [{ type: 'text', text: 'Spectate ' + live }]
      if (scene) content.push({
        type: 'text',
        text: 'Latest battle scene with scripted dialogue. Available while these turns remain in the last 24 actions. ' + live + scene
      })
      // Avoid printing an unexpected token or identity on assertion failure.
      assert.ok(data.self.id === owner && isDeepStrictEqual(result.content, content), name + ' public links')
      assert.ok(!('scene' in data) && (args.replay || !('replay' in data)))
      return data
    }
    await connect()
    const linked = sigil === 'stone'
    const delivery = { ember: 'measured', stone: 'bold' }[sigil]
    let state = await call('enter_world', { name: 'Marshal', role: 'warden', party: linked ? ['Ironwright'] : [] })
    const id = state.self.id
    const captain = { expectedHero: id, token: state.token }
    const guest = linked && await call('enter_world', { name: 'Ironwright', role: 'warden', party: [] })
    async function watch(scene) {
      const inspected = await call('inspect_world', captain)
      const plain = await call('watch_world', { id })
      const card = await call('view_world', captain, { scene })
      const history = await call('watch_world', { id, replay: true }, { scene })
      for (const view of [plain, card, history]) {
        assert.ok(isDeepStrictEqual(view.self, inspected.self))
        assert.ok(!view.tactics.controllers && !view.tactics.assists)
      }
      return history
    }
    async function act(action, params = {}) {
      await delay(state.tactics.cooldownMs + 40)
      const command = { rev: state.self.rev, action, ...params }
      const seat = state.battle && state.party[state.battle.slot]
      state = seat?.controlled
        ? await call('companion_turn', { ...command, captain: id, token: guest.token, expectedHero: guest.self.id })
        : await call('act_in_world', { ...captain, ...command })
      assert.ok(state.self.id === id && state.self.hp > 0)
      assert.equal(state.self.rev, command.rev + 1)
      return command
    }

    if (linked) await act('assign', { member: 'Ironwright', controller: guest.self.id })
    for (const target of ['e-0', 'e-2']) {
      if (target === 'e-2') await act('move', { x: -9, z: 3 })
      if (!state.battle) await act('engage', { target })
      assert.equal(state.battle.target, target)
      await act('strike', { target })
      await act('strike', { target, ...(delivery && { delivery }) })
      assert.ok(!state.battle)
    }
    assert.equal(state.self.kills, 2)
    assert.equal(state.self.xp, 50)
    assert.equal(state.self.level, 2)
    assert.equal(state.self.sigil, null)
    assert.ok(!state.town && state.self.hp < state.self.maxHp && state.tactics.sigils.includes(sigil))

    // The finisher may be a guest. The next decision is always the captain's.
    // This encounter has exactly two strikes. Derive the expected public
    // range from their committed revisions, independent of the link builder.
    const original = '#scene=' + (state.self.rev - 1) + '-' + state.self.rev
    const won = await watch(original)
    const guestAuth = guest && { token: guest.token, expectedHero: guest.self.id }
    if (guest) {
      const personal = await call('inspect_world', guestAuth)
      assert.deepEqual([personal.self.xp, personal.self.level, personal.self.kills, personal.self.rev], [50, 2, 0, 0])
      const awards = personal.tactics.assists
      assert.ok(awards.length === 2 && awards.every(a => a.captain === id && a.earned === 25))
      assert.equal(awards[0].rev, state.self.rev - 1)
    }
    const first = await act('attune', { sigil })
    const pinned = original + '~' + state.self.rev
    const { replay, sigilRecord } = await watch(pinned)
    assert.deepEqual(replay.slice(0, -1), won.replay)
    const [kill, attune] = replay.slice(-2)
    assert.equal(replay.filter(r => r.action === 'attune').length, 1)
    assert.equal(replay.filter(r => r.after.kills > r.before.kills).length, 2)
    assert.equal(kill.action, 'strike')
    assert.equal(kill.foe.id, 'e-2')
    assert.ok(kill.damage > 0 && kill.damage === kill.foe.hp && kill.counter === 0)
    assert.equal(kill.turn, 2)
    assert.equal(kill.delivery, delivery)
    assert.equal(kill.via, linked ? 'companion_turn' : 'act_in_world')
    assert.equal(kill.member.name, linked ? 'Ironwright' : 'Marshal')
    assert.equal(decisionBy(kill), linked ? 'linked' : 'captain')
    assert.deepEqual([kill.before.kills, kill.before.xp, kill.before.level], [1, 25, 1])
    assert.deepEqual([kill.after.kills, kill.after.xp, kill.after.level], [2, 50, 2])
    assert.equal(kill.after.rev, kill.before.rev + 1)
    assert.equal(kill.after.rev, first.rev)
    assert.deepEqual(kill.after, attune.before)
    assert.equal(attune.action, 'attune')
    assert.equal(attune.via, 'act_in_world')
    assert.ok(!attune.member && !attune.turn && !attune.delivery)
    assert.equal(attune.before.sigil, null)
    assert.deepEqual(attune.after, { ...attune.before, sigil, rev: first.rev + 1 })
    assert.deepEqual(sigilRecord.choice, { sigil, level: 2, rev: attune.after.rev })
    const replacement = choices[(choices.indexOf(sigil) + 1) % choices.length]
    const retry = () => call('act_in_world', { ...captain, ...first })
    assert.equal((await retry()).self.rev, first.rev + 1)
    const brief = await call('act_in_world', { ...captain, ...first, brief: true })
    assert.ok(brief.self.rev === first.rev + 1 && Array.isArray(brief.rallies) && !brief.events)
    await call('act_in_world', { ...captain, ...first, sigil: replacement }, { conflict: true })
    assert.deepEqual((await watch(pinned)).replay, replay)

    // Reconnect to the persisted room before handing off the public recording.
    await client.close()
    await worker.restart()
    await connect()
    state = await call('inspect_world', captain)
    assert.equal(state.self.sigil, sigil)
    assert.equal(state.self.hp, attune.after.hp)
    assert.equal(state.self.xp, 50)
    const resumed = await watch(pinned)
    assert.deepEqual(resumed.replay, replay)
    assert.deepEqual(resumed.sigilRecord.choice, sigilRecord.choice)
    const text = JSON.stringify(replay)
    assert.ok(!text.includes(captain.token) && !/token|controllers|expectedHero/.test(text))
    if (guest) assert.ok(!text.includes(guest.token) && !text.includes(guest.self.id))
    await callback?.(structuredClone({ origin: worker.origin, id, replay, kill, attune }))

    // A fresh full-health choice supersedes the first, but an old receipt
    // must never switch it back or change the original two public rows.
    await act('move', { x: 0, z: 0 })
    assert.equal(state.town, 'Cinderwatch')
    await act('rest')
    assert.equal(state.self.hp, state.self.maxHp)
    await act('attune', { sigil: replacement })
    const latest = await retry()
    assert.equal(latest.self.sigil, replacement)
    assert.equal(latest.self.rev, state.self.rev)
    assert.equal(latest.self.xp, 50)
    const final = await watch(pinned)
    assert.deepEqual(final.replay.slice(0, replay.length), replay)
    assert.equal(final.replay.length, replay.length + 3)
    assert.equal(final.replay.at(-1).before.sigil, sigil)
    assert.equal(final.replay.at(-1).after.sigil, replacement)
    assert.deepEqual(final.sigilRecord.choice, { sigil: replacement, level: 2, rev: state.self.rev })
    // Reopen the links copied before and after attunement on the exact
    // same later record. Only the latter can include the original choice.
    const old = findScene(final.replay, sceneRange(original), final.self)
    const chosen = findScene(final.replay, sceneRange(pinned), final.self)
    assert.equal(old.attune, undefined)
    assert.deepEqual(final.replay[old.to], kill)
    assert.equal(chosen.from, old.from)
    assert.equal(chosen.to, old.to)
    assert.deepEqual(final.replay[chosen.attune], attune)
    if (guest) {
      const own = await call('view_world', guestAuth)
      const history = await call('watch_world', { id: guest.self.id, replay: true })
      assert.ok(!own.tactics.assists && !history.tactics.assists)
      assert.deepEqual(history.replay, [])
      assert.equal(own.self.sigil, null)
      assert.equal(own.self.xp, 50)
    }
    console.log(sigil, original, pinned, '·', kill.member.name, kill.via, '· 50 XP · first choice rev', attune.after.rev,
      '· restart, retry and Cinderwatch change to', replacement, 'passed')
  } finally {
    try { await client?.close() } finally { await cleanup?.() }
  }
}

if (import.meta.main) {
  const [file, ...extra] = process.argv.slice(2)
  assert.equal(extra.length, 0, 'Pass only one optional local acceptance module')
  const callback = file ? (await import(pathToFileURL(file))).default : undefined
  if (file) assert.equal(typeof callback, 'function')
  for (const sigil of choices) await runFirstSigil(sigil, callback)
}
