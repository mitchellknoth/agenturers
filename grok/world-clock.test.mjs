import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { WorldRoom } from './world.mjs'
import { huntReward, hunts } from './regions.mjs'

function clockWorld(t) {
  t.mock.timers.enable({ apis: ['Date'], now: 1000000 })
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const context = {
    storage: {
      sql: {
        exec(sql, ...args) {
          if (sql.includes(';')) {
            db.exec(sql)
            return
          }
          const result = db.prepare(sql).all(...args)
          return { toArray: () => result }
        }
      },
      transactionSync(fn) {
        db.exec('BEGIN')
        try {
          const data = fn()
          db.exec('COMMIT')
          return data
        } catch (e) {
          db.exec('ROLLBACK')
          throw e
        }
      }
    }
  }
  let room = new WorldRoom(context)
  const invoke = async (op, body, token, expectedHero) =>
    room.fetch(
      new Request('https://room/' + op, {
        method: 'POST',
        headers: { ...(token && { authorization: 'Bearer ' + token }), ...(expectedHero && { 'x-expected-hero': expectedHero }) },
        body: JSON.stringify(body)
      })
    )
  return {
    db,
    invoke,
    get room() { return room },
    reopen: () => {
      room = new WorldRoom(context)
    }
  }
}

// Drive the same SQLite rules while advancing the game clock across lifetimes.
test('enemy and hero respawns, integer levels, admission ceiling and recent contributors', async (t) => {
  const { db, invoke } = clockWorld(t)
  const name = { name: 'Ash', role: 'warden' }
  const hero = await (await invoke('join', name)).json()
  let rev = 0
  async function act(action, opts = {}) {
    t.mock.timers.tick(301)
    const response = await invoke('act', { action, rev, ...opts }, hero.token)
    assert.equal(response.status, 200, await response.clone().text())
    rev++
    return response.json()
  }
  for (let life = 0; life < 2; life++) {
    await act('strike', { target: 'e-0' })
    const result = await act('strike', { target: 'e-0' })
    assert.equal(result.self.xp, 25 * (life + 1))
    assert.equal(result.self.level, life + 1)
    t.mock.timers.tick(20001)
    const replay = await (
      await invoke('act', { action: 'strike', rev: rev - 1, target: 'e-0' }, hero.token)
    ).json()
    assert.equal(replay.self.kills, life + 1)
    assert.equal(replay.enemies.find((e) => e.id === 'e-0').hp, 18)
  }
  // Reach a boss. Repeated low-damage marks provoke lethal retaliation.
  for (let i = 0; i < 12; i++) await act('move', { x: -48, z: -80 })
  let state = await act('mark', { target: 'e-9' })
  while (state.self.hp && rev < 100) state = await act('mark', { target: 'e-9' })
  assert.equal(state.self.hp, 0)
  assert.deepEqual(state.actions, ['rest'])
  assert.equal(state.tactics.cooldownMs, 3000)
  assert.deepEqual(state.tactics.legalActions, [])
  assert.deepEqual(state.tactics.afterCooldown, ['rest'])
  t.mock.timers.tick(3000)
  const ready = await (await invoke('look', {}, hero.token)).json()
  assert.deepEqual(ready.tactics.legalActions, ['rest'])
  const revived = await act('rest')
  assert.deepEqual(
    [revived.self.x, revived.self.z, revived.self.hp, revived.self.xp],
    [0, 0, 90, 50]
  )
  const contributors = []
  for (let i = 0; i < 32; i++) {
    const res = await invoke('join', name)
    assert.equal(res.status, 201)
    contributors.push((await res.json()).self.id)
  }
  // A full contribution ledger at the same timestamp must still credit the finisher.
  // Sort last so removing the finisher priority deterministically loses its reward.
  db.prepare('UPDATE players SET id=? WHERE id=?').run(
    'p-ffffffff-ffff-ffff-ffff-ffffffffffff',
    hero.self.id
  )
  const when = Date.now() + 301
  for (const id of contributors) db.prepare('INSERT INTO hits VALUES(?,?,?)').run('e-0', id, when)
  db.exec("UPDATE enemies SET hp=1,until=0 WHERE id='e-0'")
  const finished = await act('strike', { target: 'e-0' })
  assert.equal(finished.self.kills, 3)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM players WHERE kills>0').get().n, 32)
  assert.equal((await invoke('join', name)).status, 429)
  t.mock.timers.tick(10000)
  assert.equal((await invoke('join', name)).status, 201)
  db.exec('UPDATE population SET n=4096')
  assert.equal((await invoke('join', name)).status, 503)
})

test('regional bonus follows recent contribution and is earned once per hero per elite', async (t) => {
  const { db, invoke } = clockWorld(t)
  const hunt = hunts[0]
  const join = async (name) => await (await invoke('join', { name, role: 'warden' })).json()
  const first = await join('First')
  const second = await join('Second')
  db.prepare('UPDATE players SET x=?,z=?').run(hunt.x, hunt.z)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM enemies').get().n, 47)
  for (const elite of hunts) {
    const row = db.prepare('SELECT id,name,kind,level,x,z FROM enemies WHERE id=?').get(elite.id)
    for (const key of Object.keys(row)) assert.equal(row[key], elite[key])
  }
  // Give the second player a real contribution, then advance past the credit window.
  const act = async (hero, rev, action) => {
    const response = await invoke('act', { action, target: hunt.id, rev }, hero.token)
    assert.equal(response.status, 200)
    return response.json()
  }
  const inspect = async (hero) => await (await invoke('look', {}, hero.token)).json()
  const marked = await act(second, 0, 'mark')
  assert.equal(marked.hunts[0].creditMs, 60000)
  t.mock.timers.tick(1000)
  const retry = await act(second, 0, 'mark')
  assert.deepEqual(retry.hunts[0], { ...marked.hunts[0], creditMs: 59000 })
  t.mock.timers.tick(59000)
  const boundary = (await inspect(second)).hunts[0]
  assert.equal(boundary.contributors, 1)
  assert.equal(boundary.creditMs, 0)
  t.mock.timers.tick(1)
  assert.equal((await inspect(second)).hunts[0].contributors, 0)
  assert.equal((await inspect(first)).enemies.find((e) => e.id === hunt.id).markedMs, 0)
  db.prepare('UPDATE enemies SET hp=1 WHERE id=?').run(hunt.id)
  const won = await act(first, 0, 'strike')
  assert.equal(won.self.xp, 25 * hunt.level + hunt.bonusXp)
  assert.deepEqual(won.hunts[0], {
    ...hunt, hp: 0, maxHp: 40 * hunt.level, respawnMs: 20000,
    contributors: 0, creditMs: 0, charged: false, earned: true
  })
  assert.equal(won.enemies.find((e) => e.id === hunt.id).respawnMs, 20000)
  assert.equal((await inspect(second)).self.xp, 0)
  assert.equal((await inspect(second)).hunts[0].earned, false)
  t.mock.timers.tick(20001)
  const respawn = await inspect(first)
  assert.equal(respawn.enemies.find((e) => e.id === hunt.id).respawnMs, 0)
  assert.deepEqual(respawn.hunts[0], { ...won.hunts[0], hp: won.hunts[0].maxHp, respawnMs: 0 })
  await act(first, 1, 'mark')
  t.mock.timers.tick(301)
  const charged = await act(second, 1, 'mark')
  assert.equal(charged.hunts[0].contributors, 2)
  assert.equal(charged.hunts[0].charged, true)
  assert.equal(charged.hunts[0].creditMs, 60000)
  assert.equal((await inspect(first)).hunts[0].creditMs, 59699)
  t.mock.timers.tick(301)
  db.prepare('UPDATE enemies SET hp=1 WHERE id=?').run(hunt.id)
  await act(second, 2, 'strike')
  const cleared = await inspect(second)
  const shared = await inspect(first)
  assert.equal(shared.self.xp, 50 * hunt.level + hunt.bonusXp)
  assert.equal(cleared.self.xp, 25 * hunt.level + hunt.bonusXp)
  assert.equal(cleared.hunts[0].earned, true)
  // On the same kill the returning captain gets base XP and the new one
  // gets a trophy. Check the atlas forecast against each actual settlement.
  for (const [before, after] of [[respawn, shared], [charged, cleared]]) {
    const forecast = huntReward(before.hunts[0], before.self.xp)
    assert.equal(forecast.total, after.self.xp - before.self.xp)
    assert.equal(forecast.level, after.self.level)
  }
})

test('global hunt signals use only retained contributors and watch never refreshes credit', async (t) => {
  const { db, invoke } = clockWorld(t)
  const { id, x, z } = hunts.at(-1)
  const join = async (name) => (await invoke('join', { name, role: 'warden' })).json()
  const veteran = await join('Veteran')
  const newcomer = await join('Newcomer')
  db.prepare('UPDATE players SET x=?,z=?').run(x, z)
  await invoke('act', { action: 'mark', rev: 0, target: id }, veteran.token)
  t.mock.timers.tick(301)
  // Fill the other 31 ledger slots with newer hits, then admit a 33rd hitter.
  const hit = db.prepare('INSERT INTO hits VALUES(?,?,?)')
  for (let i = 0; i < 31; i++) hit.run(id, 'retained-' + i, Date.now())
  const reply = await invoke('act', { action: 'mark', rev: 0, target: id }, newcomer.token)
  assert.equal(reply.status, 200)
  const rally = (await reply.json()).hunts.at(-1)
  assert.equal(rally.contributors, 32)
  assert.equal(rally.creditMs, 60000)
  const changes = () => db.prepare('SELECT total_changes() AS n').get().n
  const before = changes()
  const observed = await (await invoke('watch', { id: veteran.self.id })).json()
  assert.deepEqual(observed.hunts.at(-1), { ...rally, creditMs: 0 })
  assert.equal(changes(), before)
})

test('an elite charge survives waiting, retries and reload until one attacker draws it', async (t) => {
  const { db, invoke, reopen } = clockWorld(t)
  const hunt = hunts[0]
  const create = async (name) => (await (await invoke('join', { name, role: 'seer' })).json()).token
  const a = await create('First'),
    b = await create('Second')
  db.prepare('UPDATE players SET x=?,z=?').run(hunt.x, hunt.z)
  const look = async (token) => await (await invoke('look', {}, token)).json()
  const foe = (s) => s.enemies.find((e) => e.id === hunt.id)
  async function act(token, rev, action) {
    const targeted = ['mark', 'strike'].includes(action)
    const res = await invoke('act', { rev, action, ...(targeted && { target: hunt.id }) }, token)
    assert.equal(res.status, 200)
    return res.json()
  }
  const first = await act(a, 0, 'strike')
  assert.equal(foe(first).forecast.charged, false)
  const second = await act(b, 0, 'mark')
  const charged = foe(second).forecast
  assert.equal(charged.charged, true)
  assert.equal(charged.moveName, 'Crownfall')
  assert.equal(charged.incomingDamage, 16)
  assert.equal(charged.guardedDamage, 4)
  assert.equal(foe(await act(b, 0, 'mark')).hp, foe(second).hp)
  reopen()
  t.mock.timers.tick(86400000)
  const idle = await look(b)
  assert.equal(idle.self.hp, second.self.hp)
  assert.equal(foe(idle).hp, foe(second).hp)
  assert.equal(foe(idle).forecast.charged, true)
  assert.equal(foe(idle).forecast.strikeDamage, charged.strikeDamage - 4)
  await act(a, 1, 'guard')
  assert.equal(foe(await look(b)).forecast.charged, true)
  // Cap both alternatives at the actual HP of this particular attacker.
  db.prepare('UPDATE players SET hp=2 WHERE id=?').run(second.self.id)
  const capped = foe(await look(b)).forecast
  assert.equal(capped.incomingDamage, 2)
  assert.equal(capped.guardedDamage, 2)
  t.mock.timers.tick(301)
  const defended = await act(a, 2, 'strike')
  assert.equal(first.self.hp - defended.self.hp, 4)
  assert.equal(foe(await look(b)).forecast.charged, false)
  assert.equal((await look(b)).self.hp, 2)
})

for (const role of ['warden', 'seer', 'ranger']) {
  test(role + ' can solo a full-health level-six hunt using forecast decisions', async (t) => {
    const { db, invoke } = clockWorld(t)
    const hunt = hunts.find((h) => h.level === 6)
    const { token } = await (await invoke('join', { name: 'Solo', role })).json()
    db.prepare('UPDATE players SET x=?,z=?').run(hunt.x, hunt.z)
    let state = await (await invoke('look', {}, token)).json()
    const used = new Set()
    for (let i = 0; i < 160 && !state.hunts.find((h) => h.id === hunt.id).earned; i++) {
      const enemy = state.enemies.find((e) => e.id === hunt.id)
      const f = enemy.forecast
      assert.ok(f)
      let action = 'strike'
      if (f.strikeDamage < enemy.hp) {
        if (f.charged && !state.tactics.guarding) action = 'guard'
        else if ((state.tactics.guarding ? f.guardedDamage : f.incomingDamage) >= state.self.hp)
          action = 'rest'
      }
      used.add(action)
      t.mock.timers.tick(301)
      const before = state.self.hp
      const res = await invoke(
        'act',
        { action, rev: state.self.rev, ...(action === 'strike' && { target: hunt.id }) },
        token
      )
      assert.equal(res.status, 200)
      state = await res.json()
      assert.ok(state.self.hp > 0)
      if (action === 'strike' && f.strikeDamage === enemy.hp) assert.equal(state.self.hp, before)
    }
    assert.equal(state.hunts.find((h) => h.id === hunt.id).earned, true)
    assert.deepEqual(used, new Set(['strike', 'guard', 'rest']))
    assert.equal(state.enemies.find((e) => e.id === hunt.id).forecast, null)
    t.mock.timers.tick(20001)
    state = await (await invoke('look', {}, token)).json()
    assert.equal(state.enemies.find((e) => e.id === hunt.id).forecast.charged, false)
  })
}

test('a watcher keeps both sides of a fight across a busy world poll and a room restart', async (t) => {
  const { db, invoke, reopen } = clockWorld(t)
  const heroes = []
  // Place 32 heroes per region without changing the real admission rate.
  for (let i = 0; i < 256; i++) {
    t.mock.timers.tick(10001)
    const res = await invoke('join', { name: 'Scout ' + i, role: 'warden' })
    assert.equal(res.status, 201)
    const { self, token } = await res.json()
    heroes.push({ id: self.id, token, hunt: hunts[i % 8] })
  }
  const place = db.prepare('UPDATE players SET x=?,z=?,cx=?,cz=?,seen=? WHERE id=?')
  for (const {
    id,
    hunt: { x, z }
  } of heroes) {
    place.run(x, z + 6, Math.floor((x + 100) / 25), Math.floor((z + 106) / 25), Date.now(), id)
  }
  const participants = heroes.slice(0, 48)
  for (const { id, token, hunt } of participants) {
    const res = await invoke('act', { action: 'strike', rev: 0, target: hunt.id }, token)
    assert.equal(res.status, 200)
    const state = await res.json()
    assert.equal(state.players.length, 31)
    assert.ok(state.events.some((e) => e.actor === id && e.target === hunt.id))
  }
  // Other regions keep moving long enough to displace the old global history.
  for (const { token } of heroes.slice(48)) {
    assert.equal((await invoke('act', { action: 'guard', rev: 0 }, token)).status, 200)
  }
  t.mock.timers.tick(2200)
  reopen()
  let pairs = 0
  for (const { id, hunt } of participants) {
    const { self, enemies, events, players } = await (await invoke('watch', { id })).json()
    assert.equal(self.rev, 1)
    assert.equal(enemies.find((e) => e.id === hunt.id).hp, 40 * hunt.level - 6 * 12)
    const entities = new Set([id, ...players.map((p) => p.id), ...enemies.map((e) => e.id)])
    assert.ok(
      events.length <= 64 && events.every((e) => entities.has(e.actor) && entities.has(e.target))
    )
    assert.ok(events.every((e, i) => !i || Number(e.id) > Number(events[i - 1].id)))
    if (
      events.some((e) => e.actor === id && e.target === hunt.id) &&
      events.some((e) => e.actor === hunt.id && e.target === id)
    )
      pairs++
  }
  assert.equal(pairs, participants.length)
})

test('retain a bounded hero history even when nearby actions fill the entire feed', async (t) => {
  const { invoke, db, reopen } = clockWorld(t)
  const join = async () => await (await invoke('join', { name: 'Marshal', role: 'warden' })).json()
  const watched = await join()
  await invoke('act', { action: 'strike', rev: 0, target: 'e-0' }, watched.token)
  // Reopen with a populated pre-index table to cover the upgrade path.
  db.exec('DROP INDEX hero_history')
  reopen()
  const others = await Promise.all([join(), join(), join()])
  for (let rev = 0; rev < 30; rev++) {
    t.mock.timers.tick(301)
    for (const p of others) {
      const response = await invoke('act', { action: 'guard', rev }, p.token)
      assert.equal(response.status, 200)
    }
  }
  const { events } = await (await invoke('watch', { id: watched.self.id })).json()
  assert.equal(events.length, 64)
  assert.deepEqual(
    events.slice(0, 2).map((e) => [e.actor, e.target]),
    [
      [watched.self.id, 'e-0'],
      ['e-0', watched.self.id]
    ]
  )
  assert.deepEqual(
    events.slice(2).map((e) => Number(e.id)),
    Array.from({ length: 62 }, (_, i) => i + 31)
  )
  assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, 74)
  const duplicate = await (
    await invoke('act', { action: 'strike', rev: 0, target: 'e-0' }, watched.token)
  ).json()
  assert.deepEqual(duplicate.events, events)
})

test('a veteran sees recent nearby combat on upgrade before taking a new turn', async (t) => {
  const { db, invoke, reopen } = clockWorld(t)
  const join = async () => (await invoke('join', { name: 'Echo', role: 'warden' })).json()
  const veteran = await join()
  const ally = await join()
  const id = veteran.self.id
  db.exec('DROP INDEX hero_history')
  const guard = db.prepare(
    "INSERT INTO events(actor,target,action,amount,x,z) VALUES(?,?,'guard',0,0,0)"
  )
  for (let i = 0; i < 80; i++) guard.run(id, id)
  reopen()
  assert.equal(
    (await invoke('act', { action: 'strike', rev: 0, target: 'e-0' }, ally.token)).status,
    200
  )
  const { events } = await (await invoke('watch', { id })).json()
  assert.equal(events.length, 26)
  assert.equal(events[0].id, '57')
  assert.deepEqual(
    events.slice(-2).map((e) => [e.actor, e.target]),
    [
      [ally.self.id, 'e-0'],
      ['e-0', ally.self.id]
    ]
  )
})

test('offscreen fights cannot crowd visible actions out of the feed', async (t) => {
  const { db, invoke } = clockWorld(t)
  const join = async () => (await invoke('join', { name: 'Echo', role: 'warden' })).json()
  const watcher = await join()
  const ally = await join()
  assert.equal((await invoke('act', { action: 'guard', rev: 0 }, ally.token)).status, 200)
  const hit = db.prepare(
    "INSERT INTO events(actor,target,action,amount,x,z) VALUES(?,?,'strike',1,-80,-80)"
  )
  for (let i = 0; i < 3; i++) {
    const hero = await join()
    for (let j = 0; j < 11; j++) {
      hit.run(hero.self.id, 'e-3')
      hit.run('e-3', hero.self.id)
    }
  }
  const { events } = await (await invoke('watch', { id: watcher.self.id })).json()
  assert.deepEqual(
    events.map((e) => [e.actor, e.action]),
    [[ally.self.id, 'guard']]
  )
})

test('level-two sigils replace one another and share forecast, combat and rest rules', async (t) => {
  const { db, invoke, reopen } = clockWorld(t)
  const { self, token } = await (await invoke('join', { name: 'Moth', role: 'seer' })).json()
  const hunt = hunts[0]
  const look = async () => await (await invoke('look', {}, token)).json()
  let rev = 0
  async function action(action, extra = {}, status = 200) {
    t.mock.timers.tick(301)
    const response = await invoke('act', { action, rev, ...extra }, token)
    assert.equal(response.status, status)
    if (status === 200) rev++
    return response.json()
  }
  const attune = (sigil, status) => action('attune', { sigil }, status)
  const forecast = (s) => s.enemies.find((e) => e.id === hunt.id).forecast
  await attune('ember', 409)
  db.prepare('UPDATE players SET xp=50,level=2,hp=maxHp-20,x=?,z=? WHERE id=?').run(
    hunt.x,
    hunt.z,
    self.id
  )
  const base = await look()
  assert.equal(base.tactics.restHp, 12)
  assert.deepEqual(base.tactics.sigils, ['ember', 'stone', 'bloom'])
  const fire = await attune('ember')
  assert.equal(forecast(fire).strikeDamage, forecast(base).strikeDamage + 4)
  assert.equal(forecast(fire).markDamage, forecast(base).markDamage)
  assert.equal(fire.events.at(-1).amount, 0)
  await attune('stone', 409)
  const struck = await action('strike', { target: hunt.id })
  assert.equal(
    struck.enemies.find((e) => e.id === hunt.id).hp,
    40 * hunt.level - forecast(fire).strikeDamage
  )
  while ((await look()).tactics.restHp) await action('rest')
  const full = await look()
  assert.deepEqual(full.tactics.sigils, ['stone', 'bloom'])
  await attune('ember', 409)
  const stone = await attune('stone')
  assert.equal(forecast(stone).strikeDamage, forecast(base).strikeDamage)
  assert.deepEqual([forecast(stone).incomingDamage, forecast(stone).guardedDamage], [5, 1])
  await action('mark', { target: hunt.id })
  const guarded = await action('guard')
  assert.equal(forecast(guarded).charged, true)
  assert.deepEqual([forecast(guarded).incomingDamage, forecast(guarded).guardedDamage], [13, 1])
  const heavy = await action('strike', { target: hunt.id })
  assert.equal(guarded.self.hp - heavy.self.hp, 1)
  await action('rest')
  const bloom = await attune('bloom')
  assert.equal(forecast(bloom).incomingDamage, 8)
  db.prepare('UPDATE players SET hp=maxHp-28 WHERE id=?').run(self.id)
  assert.equal((await look()).tactics.restHp, 22)
  const healed = await action('rest')
  assert.equal(healed.self.hp, self.maxHp - 6)
  assert.equal(healed.tactics.restHp, 6)
  reopen()
  db.prepare('UPDATE players SET hp=0 WHERE id=?').run(self.id)
  const dead = await look()
  assert.equal(dead.tactics.restHp, self.maxHp)
  assert.deepEqual(dead.tactics.sigils, [])
  await attune('ember', 409)
  const revived = await action('rest')
  assert.deepEqual(
    [revived.self.hp, revived.self.x, revived.self.z, revived.self.sigil],
    [self.maxHp, 0, 0, 'bloom']
  )
  assert.equal(revived.tactics.restHp, 0)
  assert.deepEqual(revived.tactics.sigils, ['ember', 'stone'])
  assert.ok(!revived.tactics.legalActions.includes('attune'))
  reopen()
  const resumed = await look()
  assert.ok(resumed.tactics.afterCooldown.includes('attune'))
  assert.deepEqual(resumed.tactics.legalActions, [])
  t.mock.timers.tick(301)
  assert.ok((await look()).tactics.legalActions.includes('attune'))
})

for (const [elapsed, expectedHp] of [[7999, 45], [8000, 49]]) {
  test(`a guarded Warden strike resolves an ally's Mark at ${elapsed} ms`, async (t) => {
    const { db, invoke } = clockWorld(t)
    const { id, x, z } = hunts[0]
    const ally = await (await invoke('join', { name: 'Scout', role: 'ranger' })).json()
    const hero = await (await invoke('join', { name: 'Echo', role: 'warden' })).json()
    db.prepare('UPDATE players SET x=?,z=?').run(x, z)
    const foe = (state) => state.enemies.find((e) => e.id === id)
    const act = async (token, rev, action) => {
      const body = { rev, action, ...(action !== 'guard' && { target: id }) }
      const response = await invoke('act', body, token)
      assert.equal(response.status, 200)
      return response.json()
    }

    const marked = foe(await act(ally.token, 0, 'mark'))
    assert.deepEqual([marked.hp, marked.markedMs], [77, 8000])
    const opening = await act(hero.token, 0, 'strike')
    assert.equal(foe(opening).hp, 61)
    // Guard while Mark still has 301 or 300 ms left, then wait exactly one cooldown.
    const guardAt = elapsed - 300
    t.mock.timers.tick(guardAt)
    const guarded = await act(hero.token, 1, 'guard')
    const { forecast, markedMs } = foe(guarded)
    assert.equal(guarded.tactics.cooldownMs, 300)
    assert.equal(markedMs, 8000 - guardAt)
    assert.equal(forecast.charged, true)
    assert.deepEqual([forecast.strikeDamage, forecast.unmarkedStrikeDamage], [16, 12])
    t.mock.timers.tick(guarded.tactics.cooldownMs)
    const hit = await act(hero.token, 2, 'strike')
    assert.equal(foe(hit).markedMs, 8000 - elapsed)
    assert.equal(foe(hit).hp, expectedHp)
    assert.equal(guarded.self.hp - hit.self.hp, 4)
  })
}

test('a marked finisher exposes the real cost of waiting through expiry', async (t) => {
  const { db, invoke } = clockWorld(t)
  const { self, token } = await (await invoke('join', { name: 'Marshal', role: 'warden' })).json()
  const { id, x, z } = hunts[1]
  db.prepare('UPDATE players SET x=?,z=?,level=4,xp=150,hp=8,sigil=? WHERE id=?').run(
    x,
    z,
    'bloom',
    self.id
  )
  db.prepare('UPDATE enemies SET hp=19,marked=? WHERE id=?').run(Date.now() + 300, id)
  const look = async () =>
    (await (await invoke('look', {}, token)).json()).enemies.find((e) => e.id === id)
  const before = await look()
  assert.equal(before.forecast.strikeDamage, 19)
  assert.equal(before.forecast.unmarkedStrikeDamage, 15)
  assert.equal(before.forecast.unmarkedMarkDamage, 6)
  db.prepare("UPDATE players SET sigil='ember' WHERE id=?").run(self.id)
  assert.equal((await look()).forecast.unmarkedStrikeDamage, 19)
  db.prepare("UPDATE players SET sigil='bloom' WHERE id=?").run(self.id)
  t.mock.timers.tick(300)
  const after = await look()
  assert.equal(after.markedMs, 0)
  assert.equal(after.forecast.strikeDamage, before.forecast.unmarkedStrikeDamage)
  assert.equal(after.forecast.markDamage, before.forecast.unmarkedMarkDamage)
  const strike = await (await invoke('act', { action: 'strike', target: id, rev: 0 }, token)).json()
  assert.equal(strike.enemies.find((e) => e.id === id).hp, 4)
  assert.equal(strike.self.hp, 0)
})

test('replay exposes only accepted actions and exact public state, retaining 24 per hero', async (t) => {
  const { db, invoke, reopen } = clockWorld(t)
  const hero = await (await invoke('join', { name: 'Private label', role: 'seer' })).json()
  const other = await (await invoke('join', { name: 'Other label', role: 'warden' })).json()
  const trail = async (id) => (await (await invoke('watch', { id, replay: true })).json()).replay
  const look = async () => await (await invoke('look', {}, hero.token)).json()
  const state = ({ self: { x, z, hp, xp, level, kills, rev, sigil }, tactics }) => ({
    x,
    z,
    hp,
    xp,
    level,
    kills,
    rev,
    sigil,
    guarding: tactics.guarding
  })
  const expected = []
  async function run(action, params = {}) {
    t.mock.timers.tick(3001)
    const before = await look()
    const res = await invoke('act', { action, rev: before.self.rev, ...params }, hero.token)
    assert.equal(res.status, 200)
    const after = await res.json()
    const entry = { action, via: '/world/act', before: state(before), after: state(after) }
    if (params.target) {
      const { id, name, kind, x, z, hp, maxHp, level } = before.enemies.find(
        (e) => e.id === params.target
      )
      entry.foe = { id, name, kind, x, z, hp, maxHp, level }
      entry.damage = hp - after.enemies.find((e) => e.id === id).hp
      entry.counter = before.self.hp - after.self.hp
    }
    expected.push(entry)
    assert.deepEqual(await trail(hero.self.id), expected.slice(-24))
    return entry
  }
  const initial = await (await invoke('act', { action: 'guard', rev: 0 }, other.token)).json()
  const independent = await trail(other.self.id)
  assert.equal(independent[0].after.rev, initial.self.rev)
  assert.deepEqual(await trail(hero.self.id), [])
  await run('move', { x: 6, z: -5 })
  await run('guard')
  await run('mark', { target: 'e-0' })
  await run('strike', { target: 'e-0' })
  const finish = await run('strike', { target: 'e-0' })
  assert.equal(finish.after.xp, 25)
  assert.equal(finish.counter, 0)
  await run('rest')
  // Start a wounded level-two hero at a guardian to cover attunement, death and revival.
  const hunt = hunts[0]
  db.prepare('UPDATE players SET level=2,xp=50,x=?,z=?,hp=1 WHERE id=?').run(
    hunt.x,
    hunt.z,
    hero.self.id
  )
  await run('attune', { sigil: 'ember' })
  const fatal = await run('mark', { target: hunt.id })
  assert.equal(fatal.after.hp, 0)
  const revived = await run('rest')
  assert.equal(revived.after.hp - revived.before.hp, hero.self.maxHp)
  assert.deepEqual([revived.after.x, revived.after.z, revived.after.sigil], [0, 0, 'ember'])
  const rejected = await invoke(
    'act',
    { action: 'move', x: 0, z: 0, rev: revived.after.rev },
    hero.token
  )
  assert.equal(rejected.status, 429)
  t.mock.timers.tick(301)
  const outOfRange = await invoke(
    'act',
    { action: 'strike', target: hunt.id, rev: revived.after.rev },
    hero.token
  )
  assert.equal(outOfRange.status, 409)
  assert.deepEqual(await trail(hero.self.id), expected)
  for (let i = 0; i < 26; i++) await run('guard')
  reopen()
  const expired = await invoke('act', { action: 'move', x: 6, z: -5, rev: 0 }, hero.token)
  assert.equal(expired.status, 409)
  assert.deepEqual(await trail(hero.self.id), expected.slice(-24))
  assert.deepEqual(await trail(other.self.id), independent)
  assert.equal(db.prepare('SELECT count(*) AS n FROM hero_replay').get().n, 25)
})

test('compact action replies count only active neighbors and bypass the scene query', async (t) => {
  const { db, invoke } = clockWorld(t)
  const { token } = await (await invoke('join', { name: 'Ash', role: 'warden' })).json()
  const command = { action: 'mark', target: 'e-0', rev: 0 }
  const compact = async () => (await invoke('act?brief=1', command, token)).json()
  const first = await compact()
  assert.equal(first.nearbyPlayers, 0)
  assert.equal(first.self.rev, 1)
  assert.equal((await invoke('act?brief=1', { action: 'rest', rev: 0 }, token)).status, 409)

  const peer = db.prepare(`INSERT INTO players(id,name,x,z,cx,cz,seen)
    VALUES(?, 'Peer sentinel', (? - 4)*25, (? - 4)*25, ?, ?, ?)`)
  const add = (id, x, z, age = 0) => peer.run(id, x, z, x, z, Date.now() - age)
  add('old', 4, 4, 300000)
  add('outside', 4, 6)
  add('corner', 3, 5, 299999)
  add('shared', 4, 4)
  const compare = async (expected) => {
    const scene = await (await invoke('act', command, token)).json()
    assert.equal(scene.players.length, expected)
    assert.ok(scene.events.length > 0)
    const reply = await compact()
    assert.deepEqual(reply, { ...first, nearbyPlayers: expected })
    assert.deepEqual(reply.self, scene.self)
    assert.deepEqual(reply.tactics, scene.tactics)
    assert.ok(!JSON.stringify(reply).includes('Peer sentinel'))
  }
  await compare(2)
  for (let i = 0; i < 40; i++) add('crowd-' + i, 5, 3)
  await compare(32)
  // An identical retry must not even read the event log.
  db.exec('DROP TABLE events')
  assert.equal((await compact()).nearbyPlayers, 32)
})

test('encounter turns rotate roles, consume a single counter and recover after a shared kill', async (t) => {
  const { db, invoke, reopen } = clockWorld(t)
  const join = async (name, party) => (await invoke('join', { name, role: 'warden', party })).json()
  const leader = await join('Marshal', ['Glasswing', 'Pathfinder'])
  const ally = await join('Ally')
  const hunt = hunts[0]
  db.prepare('UPDATE players SET x=?,z=?').run(hunt.x, hunt.z)
  const command = async (rev, action, fields = {}) => {
    t.mock.timers.tick(301)
    const r = await invoke('act', { rev, action, ...fields }, leader.token)
    assert.equal(r.status, 200)
    return r.json()
  }
  const target = { target: hunt.id }
  const engaged = await command(0, 'engage', target)
  assert.deepEqual(engaged.battle, { ...target, turn: 1, slot: 0 })
  assert.equal(engaged.self.hp, engaged.self.maxHp)
  assert.equal(engaged.hunts[0].contributors, 0)
  for (const bad of [
    { action: 'move', x: 0, z: 0 },
    { action: 'strike', target: 'e-1' },
    { action: 'party', party: [] },
    { action: 'attune', sigil: 'stone' }
  ]) {
    t.mock.timers.tick(301)
    assert.equal((await invoke('act', { rev: 1, ...bad }, leader.token)).status, 409)
  }
  const foe = (s) => s.enemies.find((e) => e.id === hunt.id)
  const hit = await command(1, 'strike', target)
  assert.equal(foe(engaged).hp - foe(hit).hp, 12)
  assert.equal(foe(hit).forecast.markDamage, 6)
  const mark = await command(2, 'mark', target)
  assert.equal(foe(hit).hp - foe(mark).hp, 6)
  assert.equal(foe(mark).forecast.strikeDamage, 17)
  assert.equal(mark.battle.slot, 2)
  const charged = foe(mark).forecast
  assert.equal(charged.charged, true)
  const block = await command(3, 'guard')
  assert.equal(mark.self.hp - block.self.hp, charged.guardedDamage)
  assert.equal(block.battle.slot, 0)
  assert.equal(foe(mark).hp, foe(block).hp)
  const retry = await command(3, 'guard')
  assert.deepEqual(retry.battle, block.battle)
  assert.deepEqual(retry.self, block.self)
  const heal = await command(4, 'rest')
  assert.equal(
    heal.self.hp,
    block.self.hp + block.tactics.restHp - foe(block).forecast.incomingDamage
  )
  const trail = (await (await invoke('watch', { id: leader.self.id, replay: true })).json()).replay
  assert.deepEqual(
    trail.map((r) => r.action),
    ['engage', 'strike', 'mark', 'guard', 'rest']
  )
  assert.deepEqual(
    trail.slice(1).map((r) => r.member.name),
    ['Marshal', 'Glasswing', 'Pathfinder', 'Marshal']
  )
  assert.equal(trail.at(-1).heal, block.tactics.restHp)
  assert.equal(trail.at(-1).response.damage, foe(block).forecast.restCounterDamage)
  assert.equal(trail.at(-2).response.damage, charged.guardedDamage)
  assert.equal(trail.at(-2).response.foe.id, hunt.id)
  assert.equal(trail.at(-2).foe, undefined)
  reopen()
  t.mock.timers.tick(1000)
  const rejoined = await (await invoke('look', {}, leader.token)).json()
  assert.deepEqual(rejoined.self, heal.self)
  assert.deepEqual(rejoined.battle, heal.battle)
  db.prepare('UPDATE enemies SET hp=1 WHERE id=?').run(hunt.id)
  assert.equal(
    (await invoke('act', { action: 'strike', rev: 0, ...target }, ally.token)).status,
    200
  )
  t.mock.timers.tick(20001)
  // Another hero has even hit the new life before the party reconnects.
  assert.equal(
    (await invoke('act', { action: 'strike', rev: 1, ...target }, ally.token)).status,
    200
  )
  const again = await (await invoke('look', {}, leader.token)).json()
  assert.equal(again.battle, null)
  assert.ok(foe(again).hp > 0)
  assert.equal(again.self.rev, heal.self.rev)
  assert.equal(again.self.xp, 25 * hunt.level + hunt.bonusXp)
  assert.equal(
    (await invoke('act', { rev: again.self.rev, action: 'strike', ...target }, leader.token))
      .status,
    409
  )
})

test('travel stops at first wilderness contact, flee reaches safety, and defeat keeps the party', async (t) => {
  const { db, invoke } = clockWorld(t)
  const { self, token } = await (
    await invoke('join', { name: 'Road', role: 'ranger', party: [] })
  ).json()
  const act = async (rev, action, more = {}) => {
    t.mock.timers.tick(301)
    const r = await invoke('act', { rev, action, ...more }, token)
    assert.equal(r.status, 200)
    return r.json()
  }
  const first = await act(0, 'move', { x: 4, z: -3 })
  assert.equal(first.town, 'Cinderwatch')
  assert.equal(first.battle, null)
  const contact = await act(1, 'move', { x: 16, z: -12 })
  assert.equal(contact.battle.target, 'e-0')
  assert.ok(Math.hypot(contact.self.x, contact.self.z) > 6)
  assert.ok(Math.hypot(contact.self.x - first.self.x, contact.self.z - first.self.z) < 12)
  assert.equal(contact.self.hp, self.maxHp)
  const safe = await act(2, 'flee')
  assert.equal(safe.battle, null)
  assert.equal(safe.town, 'Cinderwatch')
  assert.deepEqual([safe.self.x, safe.self.z], [0, 0])
  db.prepare('UPDATE players SET hp=1 WHERE id=?').run(self.id)
  await act(3, 'engage', { target: 'e-0' })
  const dead = await act(4, 'mark', { target: 'e-0' })
  assert.equal(dead.self.hp, 0)
  assert.equal(dead.battle, null)
  assert.deepEqual(dead.actions, ['rest'])
  t.mock.timers.tick(3000)
  const revived = await act(5, 'rest')
  assert.deepEqual(revived.party, safe.party)
  assert.equal(revived.self.hp, self.maxHp)
})

test('party edits require a town and a marked ranger finisher earns one shared reward receipt', async (t) => {
  const { db, invoke } = clockWorld(t)
  const { self, token } = await (await invoke('join', { name: 'Runekeeper', role: 'seer' })).json()
  const edit = { action: 'party', party: ['Pathfinder'], rev: 0 }
  db.prepare('UPDATE players SET x=14,z=12 WHERE id=?').run(self.id)
  assert.equal((await invoke('act', edit, token)).status, 409)
  db.prepare('UPDATE players SET x=-40,z=-32 WHERE id=?').run(self.id)
  const roster = await (await invoke('act', edit, token)).json()
  assert.equal(roster.town, "Wayfarer's Rest")
  const hunt = hunts[0]
  db.prepare('UPDATE players SET x=?,z=? WHERE id=?').run(hunt.x, hunt.z, self.id)
  db.prepare('UPDATE enemies SET hp=23 WHERE id=?').run(hunt.id)
  const target = { target: hunt.id }
  const run = async (action, rev) => {
    t.mock.timers.tick(301)
    const res = await invoke('act', { action, rev, ...target }, token)
    assert.equal(res.status, 200)
    return res.json()
  }
  await run('engage', 1)
  const marked = await run('mark', 2)
  assert.equal(marked.hunts[0].hp, 17)
  assert.equal(marked.enemies.find(e => e.id === hunt.id).forecast.strikeDamage, 17)
  const won = await run('strike', 3)
  assert.equal(won.self.xp, hunt.level * 25 + hunt.bonusXp)
  assert.equal(won.battle, null)
  assert.equal(won.hunts[0].earned, true)
  assert.deepEqual((await run('strike', 3)).self, won.self)
  const watch = await (await invoke('watch', { id: self.id, replay: true })).json()
  assert.equal(watch.replay.length, 4)
  assert.equal(watch.replay.at(-1).damage, 17)
  assert.equal(watch.replay.at(-1).counter, 0)
})

for (const [elapsed, trained] of [[7999, true], [8000, true], [8000, false]]) {
  test(`Mire Lantern at 27 HP: Trace ${trained}, strike after ${elapsed}ms`, async (t) => {
    const { db, invoke, reopen } = clockWorld(t)
    const leader = await (await invoke('join', { name: 'Glasswing', role: 'seer', party: ['Pathfinder'] })).json()
    const ally = await (await invoke('join', { name: 'Watcher', role: 'warden', party: [] })).json()
    const cmd = async (rev, action, extra = {}) => {
      const r = await invoke('act', { rev, action, ...extra }, leader.token)
      assert.equal(r.status, 200)
      return r.json()
    }
    const hunt = hunts.find((h) => h.name === 'Mire Lantern')
    const target = { target: hunt.id }
    const foe = (s) => s.enemies.find((e) => e.id === hunt.id)
    db.exec("UPDATE players SET xp=100,level=3,sigil='stone'")
    let rev = 0
    if (trained) {
      await cmd(rev++, 'train', { member: 'Glasswing', skill: 'trace' })
      t.mock.timers.tick(301)
    }
    db.prepare('UPDATE players SET x=?,z=?').run(hunt.x, hunt.z)
    db.prepare('UPDATE enemies SET hp=27 WHERE id=?').run(hunt.id)
    db.prepare('INSERT INTO elite_counters(enemy,phase) VALUES(?,1)').run(hunt.id)
    await cmd(rev++, 'engage', target)
    t.mock.timers.tick(301)
    const marked = await cmd(rev++, 'mark', target)
    assert.equal(foe(marked).hp, 19)
    assert.equal(marked.self.hp, leader.self.hp - 9)
    assert.equal(foe(marked).forecast.unmarkedStrikeDamage, trained ? 19 : 11)
    assert.equal(foe(marked).forecast.incomingDamage, 21)
    await invoke('act', { rev: 0, action: 'engage', ...target }, ally.token)
    reopen()
    t.mock.timers.tick(elapsed)
    const retry = await cmd(rev - 1, 'mark', target)
    assert.equal(retry.battle.setup, trained ? 'trace' : undefined)
    assert.equal(foe(retry).markedMs, Math.max(0, 8000 - elapsed))
    const forecast = foe(retry).forecast
    assert.equal(forecast.strikeDamage, trained || elapsed < 8000 ? 19 : 11)
    const struck = await cmd(rev, 'strike', target)
    assert.equal(19 - foe(struck).hp, forecast.strikeDamage)
    assert.equal(retry.self.hp - struck.self.hp, trained ? 0 : 21)
    const trail = (await (await invoke('watch', { id: leader.self.id, replay: true })).json()).replay
    assert.equal(trail.at(-2).setup, trained ? 'trace' : undefined)
    assert.equal(trail.at(-1).applied, trained && elapsed >= 8000 ? 'trace' : undefined)
  })
}

test('Wellspring belongs to Glasswing across swaps and is spent on the next party turn', async (t) => {
  const { db, invoke } = clockWorld(t)
  const { token, self } = await (await invoke('join', { name: 'Marshal', role: 'warden', party: [] })).json()
  let rev = 0
  const act = async (action, extra = {}, expected = 200) => {
    t.mock.timers.tick(301)
    const r = await invoke('act', { rev, action, ...extra }, token)
    assert.equal(r.status, expected)
    if (expected === 200) rev++
    return r.json()
  }
  const train = { member: 'Glasswing', skill: 'wellspring' }
  await act('train', train, 409)
  db.exec('UPDATE players SET xp=100,level=3,hp=85,x=40,z=32')
  await act('train', train)
  await act('train', train, 409)
  await act('train', { ...train, skill: 'trace', rev: 0 }, 409)
  await act('party', { party: ['Glasswing'] })
  db.exec("UPDATE players SET x=6,z=-5; UPDATE enemies SET hp=80,maxHp=80 WHERE id='e-0'")
  const target = { target: 'e-0' }
  await act('train', { ...train, skill: 'trace' }, 409)
  await act('engage', target)
  await act('guard')
  const ready = await act('rest')
  assert.equal(ready.battle.setup, 'wellspring')
  const f = ready.enemies.find((e) => e.id === target.target).forecast
  assert.deepEqual([f.strikeDamage, f.markDamage], [20, 11])
  const hit = await act('mark', target)
  assert.equal(hit.battle.setup, undefined)
  assert.equal(hit.enemies.find((e) => e.id === target.target).hp, 69)
  await act('rest')
  assert.equal((await act('guard')).battle.setup, undefined)
  await act('rest')
  assert.equal((await act('flee')).battle, null)
  const switched = await act('train', { ...train, skill: 'trace' })
  assert.deepEqual(switched.tactics.training, { Glasswing: 'trace', Ironwright: null, Pathfinder: null, Marshal: null })
  // Pre-redaction replay rows may already contain a training selection.
  db.prepare(`UPDATE hero_replay SET entry=json_set(entry, '$.skill','trace','$.member.name','Glasswing')
    WHERE player=? AND rev=?`).run(self.id, switched.self.rev)
  const watch = await (await invoke('watch', { id: self.id, replay: true })).json()
  assert.equal(watch.replay.find((r) => r.action === 'mark').applied, 'wellspring')
  assert.equal(watch.replay.at(-1).action, 'train')
  assert.equal(watch.replay.at(-1).member, undefined)
  assert.equal(watch.replay.at(-1).skill, undefined)
  assert.equal(watch.tactics.training, undefined)
})

test('solo Glasswing cannot carry her setup across an ally kill, another enemy life, or revival', async (t) => {
  const { db, invoke } = clockWorld(t)
  const join = async (name, party) => (await invoke('join', { name, role: 'seer', party })).json()
  const solo = await join('Glasswing', [])
  const ally = await join('Ally')
  const train = { member: 'Glasswing', skill: 'trace' }
  const target = { target: 'e-0' }
  let rev = 0
  const act = async (action, extra = {}) => {
    t.mock.timers.tick(301)
    const r = await invoke('act', { rev: rev++, action, ...extra }, solo.token)
    assert.equal(r.status, 200)
    return r.json()
  }
  db.exec('UPDATE players SET level=3,xp=100')
  assert.equal((await invoke('act', { rev: 0, action: 'train', ...train }, ally.token)).status, 409)
  assert.equal(ally.tactics.training, undefined)
  await act('train', train)
  await act('engage', target)
  assert.equal((await act('mark', target)).battle.setup, 'trace')
  const allyHit = await invoke('act', { rev: 0, action: 'strike', ...target }, ally.token)
  assert.equal(allyHit.status, 200)
  assert.equal((await (await invoke('look', {}, solo.token)).json()).battle, null)
  t.mock.timers.tick(20000)
  assert.equal((await act('engage', target)).battle.setup, undefined)
  db.prepare('UPDATE players SET hp=1 WHERE id=?').run(solo.self.id)
  const dead = await act('mark', target)
  assert.equal(dead.self.hp, 0)
  assert.equal(dead.battle, null)
  const { replay } = await (await invoke('watch', { id: solo.self.id, replay: true })).json()
  assert.equal(replay.at(-1).setup, undefined)
  t.mock.timers.tick(3000)
  assert.equal((await act('rest')).tactics.training.Glasswing, 'trace')
  assert.equal((await act('engage', target)).battle.setup, undefined)
})

test('custom leaders colliding with Glasswing cannot buy an unusable skill', async (t) => {
  const { db, invoke } = clockWorld(t)
  for (const [name, role] of [['Glasswing', 'warden'], ['glasswing', 'seer']]) {
    const { token } = await (await invoke('join', { name, role, party: [] })).json()
    db.exec('UPDATE players SET level=3,xp=100')
    const state = await (await invoke('look', {}, token)).json()
    assert.ok(state.tactics.legalActions.includes('train'))
    assert.ok(!Object.hasOwn(state.tactics.training, 'Glasswing'))
    const body = { rev: 0, action: 'train', member: 'Glasswing', skill: 'trace' }
    assert.equal((await invoke('act', body, token)).status, 409)
  }
})

test('delegated turns bind the grant, captain revision and current enemy life', async (t) => {
  const { db, invoke, reopen } = clockWorld(t)
  const join = async (name, role, party) => (await invoke('join', { name, role, party })).json()
  const captain = await join('Marshal', 'warden', ['Glasswing'])
  const guest = await join('Glasswing', 'seer')
  const wrongRole = await join('Glasswing', 'warden')
  const other = await join('Runekeeper', 'seer')
  let rev = 0
  const act = async (action, more = {}, status = 200) => {
    t.mock.timers.tick(301)
    const r = await invoke('act', { action, rev, ...more }, captain.token)
    assert.equal(r.status, status, await r.clone().text())
    if (r.ok) rev++
    return r.json()
  }
  const turn = (action, more = {}, hero = guest, expected = hero.self.id) =>
    invoke('companion', { captain: captain.self.id, action, rev, ...more }, hero.token, expected)
  const assign = { member: 'Glasswing', controller: guest.self.id }
  const target = { target: 'e-0' }
  await act('assign', { ...assign, controller: wrongRole.self.id }, 409)
  await act('assign', { ...assign, controller: other.self.id }, 409)
  await act('assign', { ...assign, member: 'Marshal' }, 409)
  await act('assign', { ...assign, member: 'Pathfinder' }, 409)
  const granted = await act('assign', assign)
  assert.deepEqual(granted.tactics.controllers, { Glasswing: guest.self.id })
  assert.deepEqual(granted.party[1], { name: 'Glasswing', role: 'seer', controlled: true })
  await act('engage', target)
  t.mock.timers.tick(301)
  assert.equal((await turn('guard')).status, 409)
  await act('strike', target)
  t.mock.timers.tick(301)
  assert.equal((await turn('guard', {}, wrongRole)).status, 403)
  assert.equal((await turn('guard', {}, guest, captain.self.id)).status, 409)
  assert.equal((await turn('mark', { target: 'e-1' })).status, 409)
  const oldRev = rev
  const r = await turn('mark', target)
  assert.equal(r.status, 200)
  rev++
  const win = await r.json()
  assert.equal(win.self.xp, 25)
  assert.equal(win.battle, null)
  assert.ok(!('controllers' in win.tactics || 'training' in win.tactics || 'token' in win))
  reopen()
  assert.deepEqual((await (await turn('mark', { ...target, rev: oldRev })).json()).self, win.self)
  assert.equal((await invoke('act', { ...target, action: 'mark', rev: oldRev }, captain.token)).status, 409)
  const guestLook = await (await invoke('look', {}, guest.token)).json()
  assert.deepEqual(guestLook.self, { ...guest.self, xp: 25 })
  const watch = await (await invoke('watch', { id: captain.self.id, replay: true })).json()
  assert.equal(watch.replay.length, rev)
  assert.ok(!JSON.stringify(watch.replay).includes(guest.self.id))
  assert.equal(watch.replay.at(-1).member.name, 'Glasswing')
  await act('assign', { ...assign, controller: null })
  assert.equal((await turn('mark', { ...target, rev: oldRev })).status, 403)
  await act('assign', assign)
  assert.equal((await turn('mark', { ...target, rev: oldRev })).status, 409)
  const edited = await act('party', { party: ['Glasswing'] })
  assert.deepEqual(edited.tactics.controllers, {})
  assert.ok(!edited.party[1].controlled)
  await act('assign', assign)
  t.mock.timers.tick(20000)
  await act('engage', target)
  await act('guard')
  // Captain overrides the assigned slot. The guest loses the revision race.
  const stale = rev
  await act('guard')
  assert.equal((await turn('guard', { rev: stale })).status, 409)
  await act('guard')
  db.exec("UPDATE enemies SET hp=1,until=0 WHERE id='e-0'")
  const kill = await (await invoke('act', { action: 'strike', rev: 0, ...target }, other.token)).json()
  assert.equal(kill.enemies.find((e) => e.id === target.target).hp, 0)
  t.mock.timers.tick(21000)
  assert.equal((await turn('mark', target)).status, 409)
  assert.equal((await (await invoke('look', {}, captain.token)).json()).battle, null)
})

test('wait windows finish on progression or lineup changes with guest authorization first', async (t) => {
  const { db, invoke } = clockWorld(t)
  const join = async (name, role, party) => (await invoke('join', { name, role, party })).json()
  const c = await join('Marshal', 'warden', ['Glasswing', 'Pathfinder'])
  const g = await join('Glasswing', 'seer')
  const other = await join('Pathfinder', 'ranger')
  const baseline = { captain: c.self.id, startRev: 1, startKills: 0, waitMs: 1000 }
  const wait = (hero, extra) => invoke('await', { ...baseline, ...extra }, hero.token, hero.self.id)
  const act = async (rev, action, extra) => {
    t.mock.timers.tick(310)
    const r = await invoke('act', { action, rev, ...extra }, c.token)
    assert.equal(r.status, 200)
  }
  await act(0, 'assign', { member: 'Glasswing', controller: g.self.id })
  const watched = wait(g)
  await act(1, 'assign', { member: 'Pathfinder', controller: other.self.id })
  assert.equal((await (await watched).json()).reason, 'assignment_changed')
  assert.equal((await (await wait(c)).json()).reason, 'assignment_changed')
  await act(2, 'party', { party: ['Glasswing', 'Pathfinder'] })
  assert.equal((await (await wait(c, { startRev: 2 })).json()).reason, 'party_changed')
  assert.equal((await wait(g)).status, 403)
  for (const [sql, reason] of [
    ['kills=2', 'kill_limit'], ['kills=0,rev=27', 'revision_limit'], ['rev=3,hp=0', 'captain_down']
  ]) {
    db.prepare('UPDATE players SET ' + sql + ' WHERE id=?').run(c.self.id)
    const r = await (await wait(c, { startRev: 3 })).json()
    assert.equal(r.status, 'finished')
    assert.equal(r.reason, reason)
    assert.equal(r.self.id, c.self.id)
    assert.ok(!('controllers' in r.tactics))
  }
})

test('ordinary training retires pending and new waits without disclosing a benched lesson', async t => {
  const { db, invoke, room } = clockWorld(t)
  const join = async (name, role, party) => (await invoke('join', { name, role, party })).json()
  const c = await join('Marshal', 'warden', ['Pathfinder'])
  const g = await join('Pathfinder', 'ranger')
  db.prepare('UPDATE players SET level=3,xp=100 WHERE id=?').run(c.self.id)
  const act = body => invoke('act', body, c.token, c.self.id)
  const baseline = { captain: c.self.id, startRev: 1, startKills: 0, waitMs: 1000 }
  const wait = async (h, startRev = 1) =>
    (await invoke('await', { ...baseline, startRev }, h.token, h.self.id)).json()
  await act({ action: 'assign', member: 'Pathfinder', controller: g.self.id, rev: 0 })
  t.mock.timers.tick(300)
  const ready = await wait(c)
  const accepted = { action: 'rest', rev: 1, expedition: ready.expedition }
  assert.equal((await act(accepted)).status, 200)
  t.mock.timers.tick(300)
  // Wait for actual subscription, independent of bearer hashing time.
  const { promise, resolve } = Promise.withResolvers()
  const subscribe = room.waits.wait.bind(room.waits)
  t.mock.method(room.waits, 'wait', (...args) => {
    const reply = subscribe(...args)
    resolve()
    return reply
  })
  const pending = wait(g)
  await promise
  assert.ok(room.waits.pending.has(g.self.id))
  const train = { action: 'train', member: 'Glasswing', skill: 'trace', rev: 2 }
  assert.equal((await act(train)).status, 200)
  assert.equal(room.waits.pending.size, 0)
  assert.equal((await act(accepted)).status, 200) // exact receipt, no new turn
  const statuses = await Promise.all([pending, wait(c), wait(g)])
  assert.deepEqual(statuses.map(s => [s.status, s.reason]), Array(3).fill(['finished', 'training_changed']))
  for (const s of statuses) {
    assert.equal(s.self.rev, 3)
    assert.doesNotMatch(JSON.stringify(s), /Glasswing|trace|controllers|"training"/)
  }
  assert.equal((await wait(c, 3)).status, 'ready')
})

test('only expedition action cooldown allows a new decision, never a stale revision or wrong bearer', async t => {
  const { invoke } = clockWorld(t)
  const { token, self } = await (await invoke('join', { name: 'Marshal', role: 'warden', party: [] })).json()
  const base = { captain: self.id, startRev: 0, startKills: 0 }
  const wait = async () => (await invoke('await', base, token, self.id)).json()
  const act = (body, id = self.id) => invoke('act', body, token, id)
  const first = { rev: 0, action: 'rest', expedition: (await wait()).expedition }
  assert.equal((await act(first)).status, 200)
  const ready = await wait()
  assert.equal(ready.tactics.cooldownMs, 300)
  const second = { ...first, rev: 1, expedition: ready.expedition }
  t.mock.timers.tick(299)
  const early = await act(second)
  assert.equal(early.status, 429)
  assert.deepEqual(await early.json(), { error: 'Action cooling down.', replan: true })
  for (const refused of [
    await act({ ...second, expedition: undefined }),
    await act({ ...second, action: 'engage', target: 'e-99' }),
    await act({ ...second, action: 'engage', target: 'e-0', opener: 'Pathfinder' }),
    await act({ ...second, action: 'engage', target: 'e-39', opener: 'Glasswing' }),
    await act({ ...second, action: 'attune', sigil: 'stone' }),
    await act({ ...first, action: 'move', x: 1, z: 1 }),
    await act(second, 'wrong')
  ]) {
    assert.ok(!refused.ok)
    assert.equal((await refused.json()).replan, undefined)
  }
  const fresh = await wait()
  assert.deepEqual(fresh.self, ready.self)
  assert.equal(fresh.tactics.cooldownMs, 1)
  t.mock.timers.tick(1)
  const move = { rev: fresh.self.rev, action: 'move', x: 1, z: 1, expedition: fresh.expedition }
  assert.equal((await act(move)).status, 200)
  assert.equal((await act(move)).status, 200)
  assert.equal((await wait()).self.rev, 2)
})

test('an ally kill between ready and Rest invalidates the expedition without changing captain revision', async (t) => {
  const { db, invoke } = clockWorld(t)
  const join = async name => (await invoke('join', { name, role: 'warden', party: [] })).json()
  const c = await join('Captain'), ally = await join('Ally')
  const base = { startRev: 0, startKills: 0 }
  const wait = async () => (await invoke('await', { captain: c.self.id, ...base }, c.token, c.self.id)).json()
  const command = (rev, action, extra) => invoke('act', { rev, action, ...extra }, c.token, c.self.id)
  const target = { target: 'e-0' }
  assert.equal((await command(0, 'engage', { ...target, expedition: (await wait()).expedition })).status, 200)
  t.mock.timers.tick(301)
  const inBattle = (await wait()).expedition
  const hit = { ...target, expedition: inBattle }
  assert.equal((await command(1, 'strike', hit)).status, 200)
  t.mock.timers.tick(301)
  const ready = await wait()
  assert.deepEqual(ready.expedition, { ...base, battleTarget: 'e-0' })
  const hp = ready.self.hp
  assert.equal((await invoke('act', { rev: 0, action: 'engage', ...target }, ally.token)).status, 200)
  t.mock.timers.tick(301)
  assert.equal((await invoke('act', { rev: 1, action: 'strike', ...target }, ally.token)).status, 200)
  const rest = { expedition: ready.expedition }
  const stale = await command(2, 'rest', rest)
  assert.equal(stale.status, 409)
  assert.match((await stale.json()).error, /battle changed/)
  const field = await wait()
  assert.equal(field.self.kills, 1)
  assert.equal(field.self.rev, 2)
  assert.equal(field.self.hp, hp)
  assert.equal(field.expedition.battleTarget, null)
  // A second foe already carries the captain's contribution from an earlier fight.
  db.exec("UPDATE enemies SET hp=1,x=2,z=0 WHERE id='e-1'")
  db.prepare("INSERT INTO hits(enemy,player,time) VALUES('e-1',?,?)").run(c.self.id, Date.now())
  t.mock.timers.tick(301)
  assert.equal((await invoke('act', { rev: 2, action: 'engage', target: 'e-1' }, ally.token)).status, 200)
  t.mock.timers.tick(301)
  assert.equal((await invoke('act', { rev: 3, action: 'strike', target: 'e-1' }, ally.token)).status, 200)
  const finished = await command(2, 'move', { x: 1, z: 1, expedition: field.expedition })
  assert.equal(finished.status, 409)
  assert.match((await finished.json()).error, /kill_limit/)
  assert.equal((await wait()).expedition, undefined)
  assert.equal((await command(1, 'strike', hit)).status, 200)
  assert.equal((await command(1, 'strike', { ...target })).status, 409)
  assert.equal((await command(2, 'rest', {})).status, 200)
})

for (const scenario of ['shared', 'direct', 'last millisecond', 'expired', 'ineligible captains', 'legacy replacement']) {
  test(`companion credit on a guardian life: ${scenario}`, async (t) => {
    const { db, invoke, reopen } = clockWorld(t)
    const join = async (name, role, party) => (await invoke('join', { name, role, party })).json()
    const guest = await join('Glasswing', 'seer')
    const bench = await join('Pathfinder', 'ranger')
    const captains = await Promise.all(['First', 'Second'].map(n => join(n, 'warden', ['Glasswing', 'Pathfinder'])))
    const ally = await join('Ally', 'warden')
    const hunt = hunts[0]
    const target = { target: hunt.id }
    const act = async (hero, rev, action, args = {}) => {
      const r = await invoke('act', { rev, action, ...args }, hero.token)
      assert.equal(r.status, 200)
    }
    const delegate = async (c, action) => {
      const r = await invoke('companion', { rev: 4, captain: c.self.id, action }, guest.token, guest.self.id)
      assert.equal(r.status, 200)
    }
    const inspect = async hero => (await (await invoke('look', {}, hero.token)).json())
    for (const c of captains) {
      await act(c, 0, 'assign', { member: 'Glasswing', controller: guest.self.id })
      t.mock.timers.tick(301)
      await act(c, 1, 'assign', { member: 'Pathfinder', controller: bench.self.id })
    }
    db.prepare('UPDATE players SET x=?,z=?').run(hunt.x, hunt.z)
    t.mock.timers.tick(301)
    for (const c of captains) await act(c, 2, 'engage', target)
    t.mock.timers.tick(301)
    for (const c of captains) {
      if (scenario === 'ineligible captains') await act(c, 3, 'guard')
      else await act(c, 3, 'strike', target)
    }
    if (scenario === 'direct') await act(guest, 0, 'strike', target)
    t.mock.timers.tick(301)
    if (scenario === 'shared') {
      // Fill the retention budget, including an old-life row for the AFK hero.
      for (let i = 0; i < 96; i++) {
        db.prepare('INSERT INTO companion_credit VALUES(?,?,?,?,?)').run(
          hunt.id, i === 0 ? -1 : 0, captains[0].self.id, i === 0 ? bench.self.id : 'old-' + i, Date.now() - 1
        )
      }
    }
    await delegate(captains[0], 'rest')
    await delegate(captains[1], 'guard')
    assert.equal((await inspect(guest)).tactics.assists, undefined)
    if (scenario === 'legacy replacement') {
      // An older Worker can replace the effective play without recording a
      // move, even at the same millisecond. Never inherit the earlier Guard.
      db.prepare('INSERT OR REPLACE INTO companion_credit VALUES(?,?,?,?,?)').run(
        hunt.id, 0, captains[1].self.id, guest.self.id, Date.now()
      )
    }
    if (scenario === 'shared')
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM companion_credit').get().n, 96)
    const before = (await inspect(guest)).self
    const allies = (await inspect(guest)).hunts.find(h => h.id === hunt.id).contributors
    assert.equal(allies, scenario === 'direct' ? 3 : scenario === 'ineligible captains' ? 0 : 2)
    reopen()
    const elapsed = scenario === 'expired' ? 60001 : scenario === 'last millisecond' ? 60000 : 301
    t.mock.timers.tick(elapsed)
    // An old successful retry cannot refresh credit. A captain can renew its own hit.
    await delegate(captains[0], 'rest')
    if (scenario !== 'ineligible captains') await act(captains[0], 5, 'mark', target)
    db.prepare('UPDATE enemies SET hp=1 WHERE id=?').run(hunt.id)
    await act(ally, 0, 'strike', target)
    const credited = !['expired', 'ineligible captains'].includes(scenario)
    const direct = scenario === 'direct'
    const xp = (credited ? 25 * hunt.level : 0) + (direct ? hunt.bonusXp : 0)
    const state = await inspect(guest)
    assert.deepEqual(state.self, { ...before, xp, level: 1 + Math.floor(xp / 50), kills: direct ? 1 : 0 })
    // In a tie the later Guard wins. At 60,000 ms only the first captain
    // renewed a direct hit. Replaying the earlier Rest cannot refresh it.
    const tied = scenario === 'shared'
    const example = scenario === 'legacy replacement' ? {} : {
      captain: captains[tied ? 1 : 0].self.id, rev: 4, action: tied ? 'guard' : 'rest'
    }
    const assists = credited && !direct ? [{ foe: hunt.name, earned: xp, total: xp, ...example }] : undefined
    assert.deepEqual(state.tactics.assists, assists)
    assert.equal(state.hunts.find(h => h.id === hunt.id).earned, direct)
    assert.equal((await inspect(bench)).self.xp, 0)
    reopen()
    await act(ally, 0, 'strike', target)
    assert.deepEqual((await inspect(guest)).self, state.self)
    assert.deepEqual((await inspect(guest)).tactics.assists, assists)
    // A future life pays its own contributors. Neither earlier captain's guest carries over.
    t.mock.timers.tick(20001)
    db.prepare('UPDATE enemies SET hp=1,until=0 WHERE id=?').run(hunt.id)
    const rev = scenario === 'ineligible captains' ? 5 : 6
    await act(captains[0], rev, 'engage', target)
    t.mock.timers.tick(301)
    await act(captains[0], rev + 1, 'strike', target)
    assert.equal((await inspect(guest)).self.xp, xp)
    assert.deepEqual((await inspect(guest)).tactics.assists, assists)
  })
}

for (const directCount of [30, 31, 32]) {
  test(`guest finisher competes only for places after ${directCount} direct recipients`, async t => {
    const { db, invoke } = clockWorld(t)
    const join = async (name, role, party) => (await invoke('join', { name, role, party })).json()
    const c = await join('Marshal', 'warden', ['Glasswing'])
    const g = await join('Glasswing', 'seer')
    const target = 'e-0'
    const act = async (rev, action, extra = {}) => {
      t.mock.timers.tick(301)
      assert.equal((await invoke('act', { rev, action, ...extra }, c.token)).status, 200)
    }
    await act(0, 'assign', { member: 'Glasswing', controller: g.self.id })
    await act(1, 'engage', { target })
    await act(2, 'guard')
    t.mock.timers.tick(301)
    const add = db.prepare('INSERT INTO players(id,xp,level,kills) VALUES(?,0,1,0)')
    for (let i = 1; i < directCount; i++) {
      const id = 'direct-' + i
      add.run(id)
      db.prepare('INSERT INTO hits VALUES(?,?,?)').run(target, id, Date.now())
    }
    for (const id of ['a-old', 'b-tied', 'c-tied']) {
      add.run(id)
      db.prepare('INSERT INTO companion_credit VALUES(?,?,?,?,?)').run(
        target, 0, c.self.id, id, Date.now() - (id === 'a-old' ? 10 : 0))
    }
    db.exec("UPDATE enemies SET hp=1 WHERE id='e-0'")
    const turn = () => invoke('companion', { rev: 3, action: 'strike', target, captain: c.self.id }, g.token, g.self.id)
    if (directCount === 31) {
      db.exec(`CREATE TRIGGER interrupt_payment BEFORE UPDATE OF xp ON players WHEN OLD.id='${g.self.id}'
        BEGIN SELECT RAISE(ABORT, 'fixture interruption'); END;`)
      await assert.rejects(turn, /fixture interruption/)
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM players WHERE xp>0').get().n, 0)
      assert.equal(db.prepare("SELECT hp FROM enemies WHERE id='e-0'").get().hp, 1)
      db.exec('DROP TRIGGER interrupt_payment')
    }
    assert.equal((await turn()).status, 200)
    const xp = id => db.prepare('SELECT xp FROM players WHERE id=?').get(id).xp
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM players WHERE xp=25').get().n, 32)
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM players WHERE kills=1').get().n, directCount)
    assert.equal(xp(g.self.id), directCount < 32 ? 25 : 0)
    const paid = await (await invoke('look', {}, g.token, g.self.id)).json()
    assert.equal(paid.tactics.assists?.length ?? 0, directCount < 32 ? 1 : 0)
    if (directCount === 30) {
      // Its credit predates action recording. Do not invent an example.
      const legacy = db.prepare("SELECT * FROM assist_award WHERE player='b-tied'").get()
      assert.equal(legacy.earned, 25)
      assert.equal(legacy.rev, null)
      assert.equal(legacy.action, null)
    }
    assert.equal(xp('b-tied'), directCount === 30 ? 25 : 0)
    assert.equal(xp('a-old'), 0)
    assert.equal(xp('c-tied'), 0)
  })
}

test('full-health Wellspring Rest and an already mitigated Guard create no assist', async t => {
  const { db, invoke } = clockWorld(t)
  const c = await (await invoke('join', { name: 'Marshal', role: 'warden', party: ['Glasswing'] })).json()
  const g = await (await invoke('join', { name: 'Glasswing', role: 'seer' })).json()
  db.exec("UPDATE players SET xp=100,level=3,sigil='stone'")
  const act = async (rev, action, extra = {}) => {
    t.mock.timers.tick(301)
    assert.equal((await invoke('act', { rev, action, ...extra }, c.token)).status, 200)
  }
  await act(0, 'assign', { member: 'Glasswing', controller: g.self.id })
  await act(1, 'train', { member: 'Glasswing', skill: 'wellspring' })
  await act(2, 'engage', { target: 'e-0' })
  await act(3, 'guard')
  db.prepare('UPDATE players SET hp=maxHp WHERE id=?').run(c.self.id)
  const turn = async (rev, action) => {
    t.mock.timers.tick(301)
    const r = await invoke('companion', { captain: c.self.id, rev, action }, g.token, g.self.id)
    assert.equal(r.status, 200)
    return r.json()
  }
  const rested = await turn(4, 'rest')
  assert.equal(rested.battle.setup, 'wellspring')
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM companion_credit').get().n, 0)
  await act(5, 'mark', { target: 'e-0' })
  await turn(6, 'guard') // Level-one ordinary counter: Stone caps both forecasts at one.
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM companion_credit').get().n, 0)
})

for (const skill of ['cover', 'challenge']) {
  test('Ironwright hands ' + skill + ' to the next slot after a charged counter', async t => {
    const { db, invoke, reopen } = clockWorld(t)
    const { self, token } = await (await invoke('join', { name: 'Ironwright', role: 'warden', party: ['Pathfinder'] })).json()
    const hunt = hunts.find(h => h.level === 3)
    const target = { target: hunt.id }
    const foe = state => state.enemies.find(e => e.id === hunt.id)
    let rev = 0
    const cmd = async (action, extra = {}) => {
      t.mock.timers.tick(301)
      const res = await invoke('act', { action, rev: rev++, ...extra }, token)
      assert.equal(res.status, 200, await res.clone().text())
      return res.json()
    }
    db.exec("UPDATE players SET level=3,xp=100,sigil='stone'")
    await cmd('train', { member: 'Ironwright', skill })
    db.prepare('UPDATE players SET x=?,z=?').run(hunt.x, hunt.z)
    db.prepare('INSERT INTO elite_counters(enemy,phase) VALUES(?,2)').run(hunt.id)
    const engaged = await cmd('engage', target)
    const action = skill === 'cover' ? 'guard' : 'mark'
    assert.equal(foe(engaged).forecast.prepares[action], skill)
    const primed = await cmd(action, action === 'mark' ? target : {})
    assert.equal(primed.self.hp, self.hp - (skill === 'cover' ? 3 : 21))
    assert.equal(primed.battle.setup, skill)
    reopen()
    t.mock.timers.tick(8000)
    const ready = await (await invoke('look', {}, token)).json()
    const f = foe(ready).forecast
    assert.equal(f.strikeDamage, skill === 'challenge' ? 17 : 11)
    assert.equal(f.incomingDamage, 9)
    assert.equal(f.attackCounterDamage, skill === 'cover' ? 3 : undefined)
    const hit = await cmd('strike', target)
    assert.equal(foe(ready).hp - foe(hit).hp, f.strikeDamage)
    assert.equal(ready.self.hp - hit.self.hp, f.attackCounterDamage ?? 9)
    assert.equal(hit.battle.setup, undefined)
    const trail = (await (await invoke('watch', { id: self.id, replay: true })).json()).replay
    assert.equal(trail.at(-1).applied, skill)
  })
}

for (const [hp, marked, expected, applied] of [
  [24, true, 19, undefined], [23, true, 23, 'quarry'], [23, false, 15, 'quarry'], [10, false, 10, undefined]
]) test('Quarry strike at ' + hp + '/46 HP, marked=' + marked, async t => {
  const { db, invoke } = clockWorld(t)
  const { token, self } = await (await invoke('join', { name: 'Pathfinder', role: 'ranger', party: [] })).json()
  db.exec('UPDATE players SET level=3,xp=100')
  const act = async (rev, action, extra) => {
    t.mock.timers.tick(301)
    const r = await invoke('act', { rev, action, ...extra }, token)
    assert.equal(r.status, 200)
    return r.json()
  }
  await act(0, 'train', { member: 'Pathfinder', skill: 'quarry' })
  db.prepare("UPDATE enemies SET hp=?,maxHp=46,marked=? WHERE id='e-0'").run(hp, marked ? Date.now()+8000 : 0)
  const target = { target: 'e-0' }
  const ready = await act(1, 'engage', target)
  const f = ready.enemies.find(e => e.id === 'e-0').forecast
  assert.equal(f.strikeDamage, expected)
  const after = await act(2, 'strike', target)
  assert.equal(after.battle?.setup, undefined)
  const trail = (await (await invoke('watch', { id: self.id, replay: true })).json()).replay
  assert.equal(trail.at(-1).damage, expected)
  assert.equal(trail.at(-1).applied, applied)
})

for (const [trace,elapsed,primed] of [[false,7999,true],[false,8000,false],[true,8000,true]]) {
  test('Volley uses the mark at commit time: Trace=' + trace + ', elapsed=' + elapsed, async t => {
    const { db, invoke, reopen } = clockWorld(t)
    const { token, self } = await (await invoke('join', { name:'Glasswing', role:'seer', party:['Pathfinder'] })).json()
    let rev = 0
    const act = async (action, extra, wait=301) => {
      t.mock.timers.tick(wait)
      const res = await invoke('act', { rev: rev++, action, ...extra }, token)
      assert.equal(res.status,200)
      return res.json()
    }
    db.exec("UPDATE players SET xp=100,level=3; UPDATE enemies SET hp=100,maxHp=100 WHERE id='e-0'")
    const target = {target:'e-0'}
    if (trace) await act('train',{member:'Glasswing',skill:'trace'})
    await act('train',{member:'Pathfinder',skill:'volley'})
    await act('engage',target)
    await act('mark',target)
    reopen()
    const hit = await act('strike',target,elapsed)
    assert.equal(hit.battle.setup,primed ? 'volley' : undefined)
    const ready = await (await invoke('look',{},token)).json()
    const forecast = ready.enemies.find(e=>e.id===target.target).forecast
    assert.equal(forecast.markDamage,8+(primed?8:0)+(elapsed<8000?4:0))
    await act('mark',target,8000)
    const actions = (await (await invoke('watch',{id:self.id,replay:true})).json()).replay
    assert.equal(actions.at(-2).damage,primed?19:11)
    assert.equal(actions.at(-2).applied,trace?'trace':undefined)
    assert.equal(actions.at(-1).damage,primed?16:8)
    assert.equal(actions.at(-1).applied,primed?'volley':undefined)
  })
}

test('Cover observes ally phase changes, the Stone floor and effective guest Guard credit', async t => {
  const {db,invoke} = clockWorld(t)
  const join = async (name,role,party) => (await (await invoke('join',{name,role,party})).json())
  const c = await join('Ironwright','warden',['Pathfinder'])
  const g = await join('Pathfinder','ranger')
  const ally = await join('Ally','seer')
  db.prepare("UPDATE players SET xp=100,level=3,sigil='stone' WHERE id=?").run(c.self.id)
  const hunt = hunts.find(h => h.level === 3)
  const target = {target:hunt.id}
  let rev=0
  const act = async (action, extra) => {
    t.mock.timers.tick(301)
    const r = await invoke('act',{rev:rev++,action,...extra},c.token)
    assert.equal(r.status,200)
    return r.json()
  }
  await act('train',{member:'Ironwright',skill:'cover'})
  await act('assign',{member:'Pathfinder',controller:g.self.id})
  db.prepare('UPDATE players SET x=?,z=?').run(hunt.x,hunt.z)
  await act('engage',target)
  const guard = await act('guard')
  const f = s => s.enemies.find(e=>e.id===hunt.id).forecast
  assert.equal(f(guard).attackCounterDamage,f(guard).guardedDamage)
  t.mock.timers.tick(301)
  assert.equal((await invoke('companion',{captain:c.self.id,rev:rev++,action:'guard'},g.token,g.self.id)).status,200)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM companion_credit').get().n,0)
  const next = await act('guard')
  assert.equal(f(next).attackCounterDamage,3)
  // Two ally turns change the phase without consuming the captain's pending setup.
  for(let i=0;i<2;i++){
    t.mock.timers.tick(301)
    assert.equal((await invoke('act',{rev:i,action:'mark',...target},ally.token)).status,200)
  }
  const current = await (await invoke('look',{},c.token)).json()
  assert.equal(f(current).attackCounterDamage,15)
  assert.equal(f(current).charged,true)
  const strike = await act('strike',target)
  assert.equal(current.self.hp-strike.self.hp,15)
  await act('flee')
  db.prepare('UPDATE players SET x=0,z=0 WHERE id=?').run(c.self.id)
  await act('engage',{target:'e-0'})
  const floor = await act('guard')
  assert.equal(floor.enemies.find(e=>e.id==='e-0').forecast.attackCounterDamage,1)
  const last = await act('mark',{target:'e-0'})
  assert.equal(floor.self.hp-last.self.hp,1)
  const trail = (await (await invoke('watch',{id:c.self.id,replay:true})).json()).replay
  assert.equal(trail.at(-1).applied,undefined)
})

test('replay credits both Quarry and a prepared attack only when each changed the result', async t => {
  const { db, invoke } = clockWorld(t)
  const { token, self } = await (await invoke('join', { name: 'Ironwright', role: 'warden', party: ['Pathfinder'] })).json()
  let rev = 0
  const act = async (action, extra) => {
    t.mock.timers.tick(301)
    const r = await invoke('act', { rev: rev++, action, ...extra }, token)
    assert.equal(r.status, 200)
    return r.json()
  }
  db.exec("UPDATE players SET xp=100,level=3; UPDATE enemies SET hp=60,maxHp=120 WHERE id='e-0'")
  const target = { target: 'e-0' }
  await act('train', { member: 'Pathfinder', skill: 'quarry' })
  await act('train', { member: 'Ironwright', skill: 'challenge' })
  await act('engage', target)
  await act('mark', target)
  const hit = await act('strike', target)
  const enemy = hit.enemies.find(e => e.id === target.target)
  assert.equal(enemy.hp, 60 - 5 - (11 + 8 + 6 + 4))
  const { replay } = await (await invoke('watch', { id: self.id, replay: true })).json()
  assert.equal(replay.at(-1).applied, 'challenge')
  assert.equal(replay.at(-1).passive, 'quarry')
})

test('private Crownfall rehearsal matches the two timing windows and keeps the learned lesson on a tie', async t => {
  const { db, invoke } = clockWorld(t)
  const { token, self } = await (
    await invoke('join', { name: 'Marshal', role: 'warden', party: ['Ironwright', 'Pathfinder'] })
  ).json()
  const look = async () => (await (await invoke('look', {}, token)).json()).tactics.drill
  assert.equal(await look(), undefined)
  db.exec("UPDATE players SET level=3,xp=100,sigil='stone'")
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all()
  const dump = () =>
    tables.map(({ name }) => db.prepare('SELECT * FROM ' + name + ' ORDER BY rowid').all())
  const before = dump()
  const first = await look()
  assert.deepEqual(await look(), first)
  assert.deepEqual(dump(), before)
  assert.deepEqual(first.cover, { early: [82, 15], late: [82, 15] })
  assert.deepEqual(first.challenge, { early: [85, 0], late: [72, 4] })
  assert.deepEqual(first.recommend, { protect: 'cover', press: 'challenge' })
  assert.equal(first.seat, 2)
  assert.deepEqual(first.basis, { hero: self.id, rev: 0, level: 3, hp: 90, sigil: 'stone' })
  db.exec("UPDATE parties SET pathfinder='quarry'")
  const quarry = await look()
  assert.deepEqual(quarry.cover, { early: [82, 11], late: [82, 11] })
  assert.deepEqual(quarry.challenge, { early: [85, 0], late: [85, 0] })
  assert.deepEqual(quarry.recommend, { protect: 'challenge', press: 'challenge' })
  db.exec("UPDATE players SET level=30; UPDATE parties SET ironwright='challenge'")
  assert.deepEqual((await look()).recommend, { protect: 'challenge', press: 'challenge' })
  db.exec('UPDATE players SET hp=1,level=3')
  assert.deepEqual((await look()).recommend, { protect: null, press: null })
})

test('Crownfall rehearsal agrees with two committed combat turns across 576 captain builds and timings', async t => {
  const { db, invoke, room } = clockWorld(t)
  const { token, self } = await (
    await invoke('join', {
      name: 'Marshal',
      role: 'warden',
      party: ['Ironwright', 'Pathfinder']
    })
  ).json()
  const foe = hunts.find(h => h.name === 'Ivory Castellan')
  const act = (rev, action, targeted) => {
    const hero = room.first('SELECT * FROM players WHERE id=?', self.id)
    room.act(hero, { action, rev, ...(targeted && { target: foe.id }) }, Date.now(), new Set())
    return room.snapshot(self.id, Date.now())
  }
  let cases = 0
  for (const level of [3, 6, 24])
    for (const hp of [1, 5, 18, 90]) {
      for (const sigil of [null, 'stone', 'ember', 'bloom'])
        for (const path of [null, 'quarry', 'volley']) {
          db.prepare('UPDATE players SET level=?,xp=?,hp=?,sigil=?').run(
            level,
            (level - 1) * 50,
            hp,
            sigil
          )
          db.prepare('UPDATE parties SET pathfinder=?').run(path)
          const drill = (await (await invoke('look', {}, token)).json()).tactics.drill
          for (const skill of ['cover', 'challenge'])
            for (const [when, ms] of [
              ['early', 7999],
              ['late', 8000]
            ]) {
              db.exec('SAVEPOINT round')
              try {
                db.prepare('UPDATE players SET x=?,z=?').run(foe.x, foe.z)
                db.prepare('UPDATE parties SET target=?,life=0,turn=2,ironwright=?').run(foe.id, skill)
                db.prepare('UPDATE enemies SET hp=26,maxHp=80 WHERE id=?').run(foe.id)
                db.prepare('INSERT INTO elite_counters(enemy,phase) VALUES(?,1)').run(foe.id)
                const attack = skill === 'challenge'
                let state = act(0, attack ? 'mark' : 'guard', attack)
                if (state.battle) {
                  t.mock.timers.tick(ms)
                  state = act(1, 'strike', true)
                }
                const actual = [state.self.hp, state.enemies.find(e => e.id === foe.id).hp]
                assert.deepEqual(
                  drill[skill][when],
                  actual,
                  JSON.stringify({ level, hp, sigil, path, skill, ms })
                )
                cases++
              } finally {
                db.exec('ROLLBACK TO round; RELEASE round')
              }
            }
        }
    }
  assert.equal(cases, 576)
})

test('Crownfall eligibility uses the confirmed canonical formation and Cinderwatch radius', async t => {
  const { db, invoke } = clockWorld(t)
  const { token } = await (
    await invoke('join', { name: 'Marshal', role: 'warden', party: ['Ironwright'] })
  ).json()
  const drill = async () => (await (await invoke('look', {}, token)).json()).tactics.drill
  db.exec('UPDATE players SET level=3,xp=100,x=6')
  assert.equal((await drill()).seat, 0)
  for (const update of ['x=6.01', 'x=-40,z=-32', 'x=40,z=32', 'x=0,z=0,hp=0']) {
    db.exec('UPDATE players SET ' + update)
    assert.equal(await drill(), undefined, update)
  }
  db.exec("UPDATE players SET hp=90; UPDATE parties SET target='e-0',life=0,turn=1")
  assert.equal(await drill(), undefined)
  db.exec("UPDATE parties SET target=NULL,companions='[]'")
  assert.equal(await drill(), undefined)
  db.exec('UPDATE parties SET companions=\'["Pathfinder"]\'')
  assert.equal(await drill(), undefined)
  db.exec("UPDATE players SET name='ironwright'")
  assert.equal(await drill(), undefined)
  db.exec("UPDATE players SET name='Ironwright',role='seer'")
  assert.equal(await drill(), undefined)
  db.exec("UPDATE players SET role='warden'")
  assert.equal((await drill()).seat, 1)
})

test('First Command previews the Ember opening, charged rescue and confirmed formation', async t => {
  const { db, invoke } = clockWorld(t)
  const { token } = await (
    await invoke('join', { name: 'Marshal', role: 'warden', party: ['Pathfinder'] })
  ).json()
  db.exec(
    "UPDATE players SET xp=100,level=3,sigil='ember'; UPDATE enemies SET hp=1 WHERE name='Mire Lantern'"
  )
  const look = async () => (await (await invoke('look', {}, token)).json()).tactics.firstCommand
  const plan = await look()
  assert.deepEqual(plan.opening, {
    vanguard: [
      [84, 102],
      [72, 87]
    ],
    regroup: [
      [78, 102],
      [66, 87]
    ]
  })
  assert.deepEqual(plan.rescue, {
    vanguard: [
      [1, 33],
      [0, 18]
    ],
    guard: [
      [7, 33],
      [0, 18]
    ],
    regroup: [
      [13, 33],
      [1, 18],
      [1, 0]
    ]
  })
  const group = ['Pathfinder', 'Glasswing', 'Ironwright']
  for (const [n, turns] of [
    [1, [3, 6, 9, 12]],
    [2, [3, 9]],
    [3, []],
    [4, [9]]
  ]) {
    db.prepare('UPDATE parties SET companions=?').run(JSON.stringify(group.slice(0, n - 1)))
    assert.deepEqual((await look()).chargedTurns, turns)
  }
  db.exec("UPDATE players SET sigil='bloom'; UPDATE parties SET companions='[\"Pathfinder\"]'")
  assert.deepEqual((await look()).rescue.regroup, [
    [23, 33],
    [11, 22],
    [0, 8]
  ])
})

test('First Command caps the actual attack, Guard and Rest costs against both forecasts and replays', async t => {
  const { db, invoke, room } = clockWorld(t)
  const { self } = await (await invoke('join', { name: 'Marshal', role: 'warden', party: [] })).json()
  const foe = hunts.find(h => h.name === 'Mire Lantern')
  const setFoe = db.prepare('UPDATE enemies SET hp=?,maxHp=120,level=?,until=0 WHERE id=?')
  const setHero = db.prepare('UPDATE players SET hp=?,level=3,xp=100,sigil=?,guard=? WHERE id=?')
  const setParty = db.prepare('UPDATE parties SET marshal=?,target=?,turn=1,life=0,setup=?')
  const setPhase = db.prepare('INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES(?,?)')
  let comparisons = 0
  for (const enemyLevel of [1, 3, 6])
    for (const sigil of ['stone', 'ember', 'bloom']) {
      for (const hp of [1, 5, 12, 13, 24, 85, 90])
        for (const enemyHp of [1, 18, 119, 120]) {
          for (const phase of [0, 2])
            for (const cover of [false, true])
              for (const lesson of ['vanguard', 'regroup']) {
                const existingGuard = hp === 5 || hp === 85
                setHero.run(hp, sigil, Number(existingGuard), self.id)
                setFoe.run(enemyHp, enemyLevel, foe.id)
                setParty.run(lesson, foe.id, cover ? 'cover' : null)
                setPhase.run(foe.id, phase)
                db.prepare('UPDATE players SET x=?,z=? WHERE id=?').run(foe.x, foe.z, self.id)
                const f = room.snapshot(self.id, Date.now()).enemies.find(e => e.id === foe.id).forecast
                const incoming = enemyLevel * (phase === 2 ? 8 : 4)
                const guard = phase === 2 ? Math.ceil(incoming / 4) : Math.max(incoming - 6, 1)
                const ward = sigil === 'stone' ? 3 : 0
                const mitigate = (raw, warding, life) =>
                  Math.min(life, Math.max(1, raw - ward - warding))
                for (const action of ['strike', 'mark', 'guard', 'rest']) {
                  const attack = action === 'strike' || action === 'mark'
                  const fresh = lesson === 'vanguard' && enemyHp === 120
                  const oldCounter = existingGuard ? guard : incoming
                  const heal = action === 'rest' ? Math.min(90 - hp, sigil === 'bloom' ? 22 : 12) : 0
                  const outgoing = Math.min(
                    enemyHp,
                    action === 'strike' ? 14 + (sigil === 'ember' ? 4 : 0) : action === 'mark' ? 5 : 0
                  )
                  const actualCost = (withLesson, withCover) => {
                    let raw = oldCounter
                    if (action === 'guard' || (attack && withLesson && fresh)) raw = guard
                    if (action === 'rest' && withLesson && lesson === 'regroup' && phase === 2)
                      raw = Math.min(raw, enemyLevel * 4)
                    return mitigate(raw, attack && withCover ? 6 : 0, hp + heal)
                  }
                  const expected = actualCost(true, cover)
                  const forecastCost = attack
                    ? (f.attackCounterDamage ?? (existingGuard ? f.guardedDamage : f.incomingDamage))
                    : action === 'rest'
                      ? f.restCounterDamage
                      : f.guardedDamage
                  assert.equal(forecastCost, expected)
                  db.exec('SAVEPOINT hit')
                  try {
                    const p = room.first('SELECT * FROM players WHERE id=?', self.id)
                    const result = room.fight(
                      p,
                      { action, target: foe.id },
                      Date.now(),
                      new Set(),
                      'warden',
                      cover ? 'cover' : null,
                      undefined,
                      lesson
                    )
                    const paid = enemyHp === outgoing ? 0 : expected
                    assert.equal(p.hp, hp + heal - paid)
                    assert.equal(result.response?.damage ?? result.counter, paid)
                    const effects = [result.applied, result.passive]
                    assert.equal(
                      effects.includes(lesson),
                      enemyHp > outgoing && paid < actualCost(false, cover)
                    )
                    assert.equal(
                      effects.includes('cover'),
                      enemyHp > outgoing && paid < actualCost(true, false)
                    )
                    if (attack) assert.equal(result.damage, outgoing)
                  } finally {
                    db.exec('ROLLBACK TO hit; RELEASE hit')
                  }
                  comparisons++
                }
              }
        }
    }
  assert.equal(comparisons, 8064)
})

test('only the canonical captain can spend a confirmed First Command visit; first choice is in Cinderwatch', async t => {
  const { db, invoke } = clockWorld(t)
  for (const [name, role, party] of [
    ['Marshal', 'seer', []],
    ['marshal', 'warden', []],
    ['Ash', 'seer', ['Marshal']]
  ]) {
    const g = await (await invoke('join', { name, role, party })).json()
    db.prepare("UPDATE players SET xp=100,level=3,sigil='stone' WHERE id=?").run(g.self.id)
    const s = await (await invoke('look', {}, g.token)).json()
    assert.ok(!Object.hasOwn(s.tactics.training, 'Marshal'))
    assert.equal(s.tactics.firstCommand, undefined)
    const drill = { hero: g.self.id, rev: 0, level: 3, hp: s.self.hp, sigil: 'stone' }
    assert.equal(
      (
        await invoke(
          'act',
          { action: 'train', member: 'Marshal', skill: 'vanguard', drill, rev: 0 },
          g.token
        )
      ).status,
      409
    )
  }
  const { self, token } = await (
    await invoke('join', { name: 'Marshal', role: 'warden', party: [] })
  ).json()
  const look = async () => (await (await invoke('look', {}, token)).json()).tactics.firstCommand
  const train = (rev, skill, drill) =>
    invoke('act', { action: 'train', member: 'Marshal', rev, skill, drill }, token)
  const set = values => db.prepare('UPDATE players SET ' + values + ' WHERE id=?').run(self.id)
  set("xp=99,level=2,sigil='ember'")
  assert.equal(await look(), undefined)
  set('xp=100,level=3,sigil=NULL')
  assert.equal(await look(), undefined)
  set("sigil='ember',x=6.01")
  assert.equal(await look(), undefined)
  set('x=-40,z=-32')
  assert.equal(await look(), undefined)
  set('x=6,z=0')
  const allowed = await look()
  assert.ok(allowed)
  assert.equal((await train(0, 'vanguard', undefined)).status, 409)
  set('hp=0')
  assert.equal(await look(), undefined)
  set('hp=90')
  db.prepare("UPDATE parties SET target='e-0',life=0,turn=1 WHERE player=?").run(self.id)
  assert.equal(await look(), undefined)
  assert.equal((await train(0, 'vanguard', allowed.basis)).status, 409)
  db.prepare('UPDATE parties SET target=NULL,turn=0 WHERE player=?').run(self.id)
  assert.equal((await train(0, 'vanguard', allowed.basis)).status, 200)
  set('x=40,z=32')
  const respec = await look()
  assert.ok(respec)
  t.mock.timers.tick(301)
  assert.equal((await train(1, 'regroup', respec.basis)).status, 200)
  assert.equal((await train(1, 'regroup', respec.basis)).status, 200)
  set('x=60,z=32')
  assert.equal(await look(), undefined)
})

test('First Command practice follows the real seats and reactions through kill or defeat', async t => {
  const { db, invoke, room } = clockWorld(t)
  const { self, token } = await (
    await invoke('join', { name: 'Marshal', role: 'warden', party: [] })
  ).json()
  const foe = hunts.find(h => h.name === 'Mire Lantern')
  const options = [
    ['opening', 'vanguard', 'strike'],
    ['opening', 'regroup', 'strike'],
    ['rescue', 'vanguard', 'rest'],
    ['rescue', 'guard', 'guard'],
    ['rescue', 'regroup', 'rest']
  ]
  for (const sigil of ['stone', 'ember', 'bloom'])
    for (const party of [
      [],
      ['Pathfinder'],
      ['Ironwright', 'Glasswing'],
      ['Pathfinder', 'Glasswing', 'Ironwright']
    ]) {
      db.prepare('UPDATE players SET xp=100,level=3,sigil=?').run(sigil)
      db.prepare(
        "UPDATE parties SET companions=?,pathfinder='quarry',glasswing='trace',ironwright='cover'"
      ).run(JSON.stringify(party))
      const { tactics } = await (await invoke('look', {}, token)).json()
      for (const [scene, lesson, first] of options) {
        const opening = scene === 'opening'
        db.exec('SAVEPOINT rehearsal')
        try {
          db.prepare('UPDATE players SET hp=?,x=?,z=?').run(opening ? 90 : 13, foe.x, foe.z)
          db.prepare('UPDATE enemies SET hp=?,maxHp=120 WHERE id=?').run(opening ? 120 : 33, foe.id)
          db.prepare('UPDATE parties SET target=?,life=0,turn=1,marshal=?').run(
            foe.id,
            lesson === 'guard' ? 'regroup' : lesson
          )
          db.prepare('INSERT INTO elite_counters(enemy,phase) VALUES(?,?)').run(foe.id, opening ? 0 : 2)
          const hp = []
          for (let i = 0; i < (opening ? 2 : 3); i++) {
            t.mock.timers.tick(301)
            const action = i ? 'strike' : first
            const hero = room.first('SELECT * FROM players WHERE id=?', self.id)
            room.act(
              hero,
              { action, rev: i, ...(action === 'strike' && { target: foe.id }) },
              Date.now(),
              new Set()
            )
            const s = room.snapshot(self.id, Date.now())
            hp.push([s.self.hp, s.enemies.find(e => e.id === foe.id).hp])
            if (!s.battle) break
          }
          assert.deepEqual(tactics.firstCommand[scene][lesson], hp)
        } finally {
          db.exec('ROLLBACK TO rehearsal; RELEASE rehearsal')
        }
      }
    }
})

test('a delegated Marshal earns the threshold on his own save and cannot lend First Command to the other captain', async t => {
  const { db, invoke } = clockWorld(t)
  const join = async (name, party) => (await (await invoke('join', { name, role: 'warden', party })).json())
  const marshal = await join('Marshal', [])
  const other = await join('Warden', ['Marshal'])
  db.prepare("UPDATE players SET level=2,xp=75,sigil='stone' WHERE id=?").run(marshal.self.id)
  const look = async g => (await (await invoke('look', {}, g.token)).json())
  const issue = async (op, g, args) => {
    t.mock.timers.tick(301)
    const res = await invoke(op, args, g.token, g.self.id)
    assert.equal(res.status, 200)
    return res.json()
  }
  const act = (rev,action,opts={}) => issue('act', other, {rev,action,...opts})
  const guest = (rev,action,opts={}) => issue('companion',marshal,{captain:other.self.id,rev,action,...opts})
  const target = {target:'e-0'}
  await act(0,'assign',{member:'Marshal',controller:marshal.self.id})
  await act(1,'engage',target)
  await act(2,'mark',target)
  const finish = await guest(3,'strike',target)
  assert.equal(finish.battle,null)
  const personal = await look(marshal)
  assert.deepEqual([personal.self.xp,personal.self.level,personal.self.rev,personal.self.kills],[100,3,0,0])
  await issue('act',marshal,{ action:'train',member:'Marshal',skill:'vanguard',rev:0,drill:personal.tactics.firstCommand.basis })
  t.mock.timers.tick(20001)
  await act(4,'engage',target)
  const fresh = await act(5,'guard')
  const enemy = s => s.enemies.find(e=>e.id===target.target)
  assert.equal(enemy(fresh).hp,18)
  assert.equal(enemy(fresh).forecast.attackCounterDamage,undefined)
  const untrained = await guest(6,'strike',target)
  assert.equal(fresh.self.hp-untrained.self.hp,4)
  const personalFight = await issue('act',marshal,{action:'engage',rev:1,...target})
  assert.equal(enemy(personalFight).forecast.attackCounterDamage,undefined)
  assert.equal(enemy(personalFight).forecast.incomingDamage,1)
})

test('public numeric costs do not identify an unused Marshal lesson', async t => {
  const {db,invoke} = clockWorld(t)
  const {self}=await (await invoke('join',{name:'Marshal',role:'warden',party:[]})).json()
  db.exec("UPDATE parties SET target='e-0',life=0,turn=1; UPDATE players SET xp=100,level=3,sigil='ember'")
  const publicForecast=async lesson=>{
    db.prepare('UPDATE parties SET marshal=?').run(lesson)
    const s=await (await invoke('watch',{id:self.id})).json()
    return s.enemies.find(e=>e.id==='e-0').forecast
  }
  for(const [hp,guard,life] of [[1,0,90],[18,1,90],[18,0,1]]){
    db.prepare("UPDATE enemies SET hp=?,maxHp=? WHERE id='e-0'").run(hp,hp)
    db.prepare('UPDATE players SET guard=?,hp=?').run(guard,life)
    assert.deepEqual(await publicForecast('vanguard'),await publicForecast(null))
    assert.deepEqual(await publicForecast('regroup'),await publicForecast(null))
  }
  db.exec("UPDATE parties SET setup='cover'; UPDATE players SET level=121,hp=90,guard=0; UPDATE enemies SET level=3,hp=120,maxHp=120 WHERE id='e-0'")
  const cover = await publicForecast(null)
  assert.deepEqual([cover.strikeDamage,cover.markDamage,cover.attackCounterDamage],[120,120,6])
  assert.deepEqual(await publicForecast('vanguard'),cover)
})

test('Survey Lodge first contact changes on respawn and matches the actual intercepted move', async t => {
  const { db, invoke } = clockWorld(t)
  const hero = await (await invoke('join', { name:'Scout', role:'ranger', party:[] })).json()
  const inspect = async () => (await (await invoke('look', {}, hero.token)).json())
  db.prepare('UPDATE players SET x=-40,z=-32 WHERE id=?').run(hero.self.id)
  db.prepare('UPDATE enemies SET hp=0,until=?').run(Date.now() + 60000)
  const initial = await inspect()
  const route = initial.tactics.survey.find(h => h.id === 'e-40').direct
  assert.equal(route.contact, null)
  assert.equal(route.beyondSight, false)
  assert.ok(initial.tactics.survey.find(h => h.id === 'e-45').direct.beyondSight)
  db.prepare("UPDATE enemies SET x=?,z=?,until=? WHERE id='e-0'").run(route.next.x, route.next.z, Date.now()+1)
  t.mock.timers.tick(1)
  const fresh = await inspect()
  assert.equal(fresh.self.rev, initial.self.rev)
  const revised = fresh.tactics.survey.find(h => h.id === 'e-40').direct
  assert.deepEqual(revised.contact, { id:'e-0', move:1 })
  const after = await (await invoke('act', { action:'move',rev:fresh.self.rev,...revised.next }, hero.token)).json()
  assert.equal(after.battle.target, revised.contact.id)
  assert.equal(after.tactics.survey, undefined)
})

test('Under the Bell settles only personal same-life contributions with ordinary retained credit', async t => {
  const { db, invoke, reopen } = clockWorld(t)
  const join = async (name, party) => (await invoke('join', { name, role:'warden', ...(party && {party}) })).json()
  const captain = await join('Marshal', ['Ironwright'])
  const guest = await join('Ironwright')
  const ally = await join('Hunter')
  const read = async hero => (await invoke('look', {}, hero.token, hero.self.id)).json()
  const travel = (hero, x, z) => db.prepare('UPDATE players SET x=?,z=? WHERE id=?').run(x,z,hero.self.id)
  const act = async (hero, action, extra={}) => {
    t.mock.timers.tick(301)
    const { self } = await read(hero)
    const response = await invoke('act', {action, rev:self.rev, ...extra}, hero.token, self.id)
    assert.equal(response.status,200,await response.clone().text())
    return response.json()
  }
  const turn = async action => {
    t.mock.timers.tick(301)
    const { self } = await read(captain)
    const response = await invoke('companion', {action,captain:self.id,rev:self.rev,
      ...(['mark','strike'].includes(action) && {target:'e-43'})}, guest.token, guest.self.id)
    assert.equal(response.status,200,await response.clone().text())
  }
  const charge = () => db.prepare("INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES('e-43',2)").run()
  const soften = () => db.prepare("UPDATE enemies SET hp=1,until=0 WHERE id='e-43'").run()
  const pin = { action:'pin_bell', rev:0 }
  assert.equal((await invoke('act',pin,captain.token,captain.self.id)).status,409)
  travel(captain,40,32)
  assert.equal((await invoke('act',pin,captain.token)).status,400)
  assert.equal((await invoke('act',pin,captain.token,guest.self.id)).status,409)
  await act(captain,'pin_bell')
  assert.equal((await (await invoke('act',pin,captain.token,captain.self.id)).json()).self.rev,1)
  await act(captain,'assign',{member:'Ironwright',controller:guest.self.id})
  travel(captain,55,56)
  travel(ally,55,56)
  const engage = () => act(captain,'engage',{target:'e-43'})
  const finish = async () => { soften(); await act(ally,'strike',{target:'e-43'}) }
  const nextLife = () => {
    t.mock.timers.tick(20001)
    db.prepare('UPDATE players SET hp=maxHp WHERE id IN (?,?)').run(captain.self.id,ally.self.id)
  }
  await engage()
  await act(captain,'mark',{target:'e-43'})
  charge()
  await turn('guard')
  assert.equal((await read(captain)).tactics.huntHall.guarded,false)
  await finish()
  assert.equal((await read(captain)).tactics.huntHall.status,'pinned')
  nextLife()
  await engage()
  charge()
  await act(captain,'guard')
  await turn('mark')
  assert.equal((await read(captain)).tactics.huntHall.hit,false)
  await finish()
  nextLife()
  await engage()
  charge()
  await act(captain,'guard')
  await act(captain,'mark',{target:'e-43'})
  t.mock.timers.tick(60001)
  assert.equal((await read(captain)).tactics.huntHall.hit,false)
  await act(captain,'guard')
  await turn('mark') // Guest can refresh ordinary captain credit only.
  await finish()
  assert.equal((await read(captain)).tactics.huntHall.status,'pinned')
  nextLife()
  await engage()
  charge()
  await act(captain,'guard')
  await act(captain,'mark',{target:'e-43'})
  await act(captain,'flee')
  assert.equal((await read(captain)).tactics.huntHall.forfeited,true)
  travel(captain,55,56)
  await engage()
  await act(captain,'mark',{target:'e-43'})
  await finish()
  assert.equal((await read(captain)).tactics.huntHall.status,'pinned')
  nextLife()
  await engage()
  charge()
  db.prepare('UPDATE players SET hp=1 WHERE id=?').run(captain.self.id)
  const down = await act(captain,'guard')
  assert.equal(down.self.hp,0)
  assert.equal(down.tactics.huntHall.forfeited,true)
  t.mock.timers.tick(3000)
  await act(captain,'rest')
  await finish()
  nextLife()
  travel(captain,55,56)
  await engage()
  charge()
  // Another hunter takes the telegraphed heavy before the captain's guard.
  await act(ally,'mark',{target:'e-43'})
  assert.equal((await act(captain,'guard')).tactics.huntHall.guarded,false)
  charge()
  assert.equal((await act(captain,'guard')).tactics.huntHall.guarded,true)
  const before = await act(captain,'mark',{target:'e-43'})
  reopen()
  const seen = await read(captain)
  assert.equal(seen.tactics.huntHall.hit,true)
  t.mock.timers.tick(60000-301) // ally's finishing command lands on the inclusive boundary
  await finish()
  const won = await read(captain)
  assert.equal(won.tactics.huntHall.status,'won')
  assert.equal(won.self.xp-before.self.xp,125)
  assert.equal(won.self.rev,before.self.rev)
  assert.equal((await invoke('act',{action:'mount_pennant',rev:won.self.rev},captain.token,captain.self.id)).status,409)
  travel(captain,40,32)
  const mounted = await act(captain,'mount_pennant')
  assert.equal(mounted.tactics.huntHall.status,'mounted')
  assert.equal(mounted.self.xp,won.self.xp)
  reopen()
  const retry = await invoke('act',{action:'mount_pennant',rev:won.self.rev},captain.token,captain.self.id)
  assert.equal((await retry.json()).self.rev,mounted.self.rev)
  const pub = await (await invoke('watch',{id:captain.self.id,replay:true})).json()
  assert.doesNotMatch(JSON.stringify(pub),/huntHall|pin_bell|mount_pennant/)
})

test('a displaced Bell hit cannot return with delegated credit and a new personal finisher can win', async t => {
  const {db,invoke} = clockWorld(t)
  const create = async (name,party) => (await invoke('join',{name,role:'warden',...(party && {party})})).json()
  const leader = await create('Marshal',['Ironwright'])
  const guest = await create('Ironwright')
  const rival = await create('Hunter')
  const sql = (s,...args) => db.prepare(s).run(...args)
  sql('UPDATE players SET x=40,z=32 WHERE id=?',leader.self.id)
  const act = async (h,action,extra={}) => {
    t.mock.timers.tick(301)
    const {rev} = db.prepare('SELECT rev FROM players WHERE id=?').get(h.self.id)
    const response = await invoke('act',{action,rev,...extra},h.token,h.self.id)
    assert.equal(response.status,200)
    return response.json()
  }
  await act(leader,'pin_bell')
  await act(leader,'assign',{member:'Ironwright',controller:guest.self.id})
  sql('UPDATE players SET x=55,z=56')
  await act(leader,'engage',{target:'e-43'})
  sql("INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES('e-43',2)")
  await act(leader,'guard')
  await act(leader,'strike',{target:'e-43'})
  for (let i=0;i<31;i++) sql("INSERT INTO hits VALUES('e-43',?,?)",'retained-'+i,Date.now()+1)
  await act(rival,'mark',{target:'e-43'})
  const read = async () => (await invoke('look',{},leader.token)).json()
  assert.equal((await read()).tactics.huntHall.hit,false)
  await act(leader,'guard')
  t.mock.timers.tick(301)
  const guestMark = await invoke('companion',{action:'mark',target:'e-43',rev:(await read()).self.rev,captain:leader.self.id},guest.token,guest.self.id)
  assert.equal(guestMark.status,200)
  assert.equal((await read()).tactics.huntHall.hit,false)
  sql("UPDATE enemies SET hp=1,until=0 WHERE id='e-43'")
  await act(rival,'strike',{target:'e-43'})
  assert.equal((await read()).tactics.huntHall.status,'pinned')
  t.mock.timers.tick(20001)
  sql('UPDATE players SET hp=maxHp')
  await act(leader,'engage',{target:'e-43'})
  const normal = await act(leader,'guard')
  assert.equal(normal.tactics.huntHall.guarded,false)
  sql("INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES('e-43',2)")
  await act(leader,'guard')
  sql("UPDATE enemies SET hp=1,until=0 WHERE id='e-43'")
  const finish = await act(leader,'strike',{target:'e-43'})
  assert.equal(finish.tactics.huntHall.status,'won')
  assert.equal(finish.self.xp-normal.self.xp,125)
})

test('Take Point checks the owner, unlock and active seat without changing formation or road contact', async t => {
  const { db, invoke } = clockWorld(t)
  const captain = await (await invoke('join', { name: 'Marshal', role: 'warden', party: ['Glasswing'] })).json()
  const { token, self } = captain
  const target = 'e-0'
  const choose = { action: 'engage', target, opener: 'Glasswing', rev: 0 }
  const attempt = (params, id = self.id) => invoke('act', params, token, id)
  db.prepare('UPDATE players SET xp=149,level=3 WHERE id=?').run(self.id)
  assert.equal((await attempt(choose)).status, 409)
  db.prepare('UPDATE players SET xp=150,level=4 WHERE id=?').run(self.id)
  assert.equal((await invoke('act', choose, token)).status, 400)
  assert.equal((await attempt(choose, 'p-wrong')).status, 409)
  for (const opener of ['Marshal', 'Pathfinder'])
    assert.equal((await attempt({ ...choose, opener })).status, 409)
  assert.equal((await attempt({ ...choose, target: 'e-40' })).status, 409)
  const chosen = await (await attempt(choose)).json()
  assert.deepEqual(chosen.battle, { target, turn: 1, slot: 1 })
  assert.deepEqual(chosen.party.map(m => m.name), ['Marshal','Glasswing'])
  assert.equal(chosen.self.xp, 150)
  t.mock.timers.tick(301)
  await attempt({ action: 'flee', rev: 1 })
  t.mock.timers.tick(301)
  const road = await (await attempt({ action: 'move', x: 10, z: -8, rev: 2 })).json()
  assert.deepEqual(road.battle, { target, turn: 1, slot: 0 })
})

test('Take Point can put Regroup on all three Mire charges without changing XP', async t => {
  const { db, invoke } = clockWorld(t)
  const target = 'e-40'
  const hunt = hunts.find(h => h.id === target)
  for (const opener of [undefined, 'Runekeeper']) {
    const { token, self } = await (await invoke('join', {
      name: 'Marshal', role: 'warden', party: ['Runekeeper', 'Watchtower']
    })).json()
    db.prepare("UPDATE players SET xp=150,level=4,sigil='stone',x=?,z=? WHERE id=?").run(hunt.x, hunt.z, self.id)
    db.prepare("UPDATE parties SET marshal='regroup' WHERE player=?").run(self.id)
    let rev = 0
    async function act(action, params) {
      t.mock.timers.tick(301)
      const result = await invoke('act', { action, rev: rev++, ...params }, token, self.id)
      assert.equal(result.status, 200, await result.clone().text())
      return result.json()
    }
    let s = await act('engage', { target, opener })
    while (s.battle) {
      assert.ok(rev <= 12)
      const foe = s.enemies.find(e => e.id === target)
      const defend = foe.hp > foe.forecast.strikeDamage && foe.forecast.charged
      s = defend ? await act(s.party[s.battle.slot].name === 'Marshal' ? 'rest' : 'guard') : await act('strike', { target })
    }
    assert.deepEqual([s.self.hp, s.self.xp, rev], [opener ? 27 : 9, 290, 13])
    t.mock.timers.tick(120001)
  }
})

test('a pinned opener receipt from a previous deployment retains its seat', async t => {
  const { db, invoke } = clockWorld(t)
  const hero = await (await invoke('join', { name: 'Marshal', role: 'warden', party: ['Pathfinder'] })).json()
  const engage = { action: 'engage', target: 'e-0', rev: 0, opener: 'Pathfinder' }
  const act = (cmd, id = hero.self.id) => invoke('act', cmd, hero.token, id)
  db.exec('UPDATE players SET xp=150,level=4')
  db.exec("UPDATE parties SET target='e-0',life=0,turn=1,openingSlot=1; UPDATE players SET rev=1")
  db.prepare('INSERT INTO receipts(player,rev,body) VALUES(?,0,?)').run(hero.self.id, JSON.stringify(['engage','e-0','Pathfinder']))
  const retried = await (await act(engage)).json()
  assert.deepEqual(retried.battle, { target: 'e-0', slot: 1, turn: 1 })
  assert.equal(retried.self.rev, 1)
  assert.equal((await act(engage, 'another-hero')).status, 409)
  assert.equal((await invoke('act', engage, hero.token)).status, 400)
  assert.equal((await act({ ...engage, opener: 'Glasswing' })).status, 409)
})

test('stored Dusk survives restart, charges once, and records only actual capped HP saved on the deciding save', async t => {
  const { db, invoke, reopen } = clockWorld(t)
  const join = async (name, role, party) => (await invoke('join', { name, role, party })).json()
  const leader = await join('Marshal', 'warden', ['Runekeeper'])
  const guest = await join('Runekeeper', 'seer', [])
  const target = 'e-40'
  const captain = leader.self.id
  db.prepare("UPDATE players SET level=5,xp=200,hp=12,sigil='stone' WHERE id=?").run(captain)
  const assignment = await invoke('act', { action:'assign', member:'Runekeeper', controller:guest.self.id, rev:0 }, leader.token)
  assert.equal(assignment.status, 200)
  db.prepare("UPDATE parties SET runekeeper='dusk',target=?,turn=2,life=0 WHERE player=?").run(target,captain)
  db.prepare('UPDATE enemies SET hp=27 WHERE id=?').run(target)
  const foe = db.prepare('SELECT x,z FROM enemies WHERE id=?').get(target)
  db.prepare('UPDATE players SET x=?,z=? WHERE id=?').run(foe.x,foe.z,captain)
  db.prepare('INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES(?,2)').run(target)
  reopen()
  t.mock.timers.tick(301)
  const read = async (op, body, who) => {
    const reply = await invoke(op, body, who?.token, who?.self.id)
    assert.equal(reply.status,200,await reply.clone().text())
    return reply.json()
  }
  const waiting = await read('await', {captain,startRev:1,startKills:0,waitMs:1}, guest)
  const f = waiting.enemies.find(e => e.id === target).forecast
  assert.deepEqual([f.markDamage,f.incomingDamage,f.markCounterDamage,f.guardedDamage],[10,12,9,3])
  assert.equal(waiting.lastPartyRune,undefined)
  const cmd = {action:'mark',target,captain,rev:1,expedition:waiting.expedition}
  const result = await read('companion',cmd,guest)
  const fact = {skill:'dusk',amount:3}
  assert.equal(result.self.hp,3)
  assert.deepEqual(result.lastPartyRune,{...fact,foe:'Mire Lantern'})
  assert.equal(result.tactics.lastRune,undefined)
  reopen()
  assert.deepEqual((await read('companion',cmd,guest)).lastPartyRune,result.lastPartyRune)
  const own = await read('look',{},guest)
  assert.equal(own.self.rev,0)
  assert.deepEqual(own.tactics.lastRune,fact)
  assert.equal(own.lastPartyRune,undefined)
  assert.equal((await read('look',{},leader)).tactics.lastRune,undefined)
  const watched = await read('watch',{id:captain,replay:true})
  assert.deepEqual(watched.replay.at(-1).rune,fact)
  assert.equal(watched.enemies.find(e=>e.id===target).forecast.charged,false)
  assert.equal((await read('watch',{id:guest.self.id})).tactics.lastRune,undefined)
})

test('Runekeeper training is owner-pinned, L5 and canonical, closes prior expeditions, and survives roster edits', async t => {
  const {db,invoke,reopen} = clockWorld(t)
  const join = async (name,role) => (await invoke('join',{name,role,party:[]})).json()
  const keeper = await join('Runekeeper','seer'), impostor = await join('Runekeeper','ranger')
  const train = (h,rev,skill,pin=h.self.id) => invoke('act',{rev,action:'train',member:'Runekeeper',skill},h.token,pin)
  db.exec('UPDATE players SET xp=199,level=4')
  assert.equal((await train(keeper,0,'dawn')).status,409)
  db.exec('UPDATE players SET xp=200,level=5')
  assert.equal((await train(keeper,0,'dawn',null)).status,400)
  assert.equal((await train(keeper,0,'dawn',impostor.self.id)).status,409)
  assert.equal((await train(impostor,0,'dawn')).status,409)
  const saved = await (await train(keeper,0,'dawn')).json()
  assert.equal(saved.tactics.training.Runekeeper,'dawn')
  reopen()
  assert.equal((await train(keeper,0,'dawn')).status,200)
  assert.equal((await train(keeper,0,'dusk')).status,409)
  const ended = await (await invoke('await',{captain:keeper.self.id,startRev:0,startKills:0,waitMs:1},keeper.token,keeper.self.id)).json()
  assert.equal(ended.reason,'rune_changed')
  const act = async (action,rev,rest={}) => {
    t.mock.timers.tick(301)
    const r = await invoke('act',{action,rev,...rest},keeper.token,keeper.self.id)
    assert.equal(r.status,200,await r.clone().text())
    return r.json()
  }
  const target = 'e-0'
  await act('engage',1,{target})
  const hit = await act('mark',2,{target})
  assert.equal(hit.enemies.find(e=>e.id===target).hp,2)
  const fact = {skill:'dawn',amount:6,foe:'wraith 1'}
  assert.deepEqual(hit.lastPartyRune,fact)
  await act('flee',3)
  await act('train',4,{member:'Runekeeper',skill:'dusk'})
  for(let rev=5;rev<30;rev++) await act('party',rev,{party:rev%2?['Ironwright']:[]})
  reopen()
  const watch = await (await invoke('watch',{id:keeper.self.id,replay:true})).json()
  assert.equal(watch.replay.length,24)
  assert.ok(watch.replay.every(entry=>!entry.rune))
  assert.deepEqual(watch.lastPartyRune,fact)
  assert.equal(watch.tactics.training,undefined)
  const personal = await (await invoke('look',{},keeper.token)).json()
  assert.deepEqual(personal.tactics.lastRune,{skill:'dawn',amount:6})
  assert.equal(personal.tactics.training.Runekeeper,'dusk')
})

test('Dusk handoff uses actual remaining Mark time and landed HP at the 26/27 Lantern boundary', async t => {
  const {db,invoke} = clockWorld(t)
  const captain = await (await invoke('join',{name:'Marshal',role:'warden',party:['Runekeeper']})).json()
  const id = captain.self.id, target = 'e-40'
  const foe = db.prepare('SELECT x,z FROM enemies WHERE id=?').get(target)
  db.prepare("UPDATE players SET level=5,xp=200,sigil='stone',x=?,z=? WHERE id=?").run(foe.x,foe.z,id)
  const act = async (action,rev) => {
    const r = await invoke('act',{action,rev,target},captain.token,id)
    assert.equal(r.status,200,await r.clone().text())
    return r.json()
  }
  let rev=0
  for (const [startHp,elapsed,remaining,partyHp] of [[27,7999,0,3],[27,8000,1,0],[26,8000,0,3]]) {
    db.prepare('UPDATE players SET xp=200,level=5,hp=12,ready=0 WHERE id=?').run(id)
    db.prepare('UPDATE enemies SET hp=?,marked=0,until=0 WHERE id=?').run(startHp,target)
    db.prepare("UPDATE parties SET runekeeper='dusk',target=?,life=(SELECT life FROM enemies WHERE id=?),turn=2,setup=NULL WHERE player=?").run(target,target,id)
    db.prepare('INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES(?,2)').run(target)
    const hit = await act('mark',rev++)
    assert.equal(hit.self.hp,3)
    assert.deepEqual(hit.lastPartyRune,{skill:'dusk',amount:3,foe:'Mire Lantern'})
    t.mock.timers.tick(elapsed)
    const inspect = await (await invoke('look',{},captain.token,id)).json()
    const expected = inspect.enemies.find(e=>e.id===target)
    assert.equal(expected.hp - expected.forecast.strikeDamage,remaining)
    const result = await act('strike',rev++)
    assert.equal(result.self.hp,partyHp)
    assert.equal(result.enemies.find(e=>e.id===target).hp,remaining)
  }
})

test('outside hits and counters can erase an observed rune benefit before the Mark commits', async t => {
  const {db,invoke} = clockWorld(t)
  const join = async (name,role) => (await invoke('join',{name,role,party:[]})).json()
  const keeper = await join('Runekeeper','seer'), ally = await join('Other','warden')
  async function play(who,action,rev,body={}) {
    t.mock.timers.tick(301)
    const reply = await invoke('act',{rev,action,...body},who.token,who.self.id)
    assert.equal(reply.status,200,await reply.clone().text())
    return reply.json()
  }
  db.prepare('UPDATE players SET xp=200,level=5 WHERE id=?').run(keeper.self.id)
  for(const [i,skill] of ['dawn','dusk'].entries()) {
    const target = i ? 'e-40' : 'e-11'
    await play(keeper,'train',4*i,{member:'Runekeeper',skill})
    const {x,z} = db.prepare('SELECT x,z FROM enemies WHERE id=?').get(target)
    db.prepare('UPDATE players SET x=?,z=?').run(x,z)
    if (i) db.prepare('INSERT OR REPLACE INTO elite_counters(enemy,phase) VALUES(?,2)').run(target)
    const state = await play(keeper,'engage',4*i+1,{target})
    const preview = state.enemies.find(e=>e.id===target).forecast
    if (i) assert.equal(preview.markCounterDamage,12)
    else assert.equal(preview.markDamage,16)
    await play(ally,'engage',3*i,{target})
    await play(ally,i?'guard':'strike',3*i+1,i?{}:{target})
    const result = await play(keeper,'mark',4*i+2,{target})
    assert.equal(result.lastPartyRune,undefined)
    const replay = await (await invoke('watch',{id:keeper.self.id,replay:true})).json()
    assert.equal(replay.replay.at(-1).damage,10)
    assert.equal(replay.replay.at(-1).rune,undefined)
    assert.equal((await (await invoke('look',{},keeper.token)).json()).tactics.lastRune,undefined)
    await play(keeper,'flee',4*i+3)
    await play(ally,'flee',3*i+2)
  }
})

test('reserve rune training works in each town and lineup changes keep the rune but revoke the guest', async t => {
  const {db,invoke} = clockWorld(t)
  const leader = await (await invoke('join',{name:'Marshal',role:'warden',party:[]})).json()
  const rk = await (await invoke('join',{name:'Runekeeper',role:'seer'})).json()
  db.prepare('UPDATE players SET xp=200,level=5 WHERE id=?').run(leader.self.id)
  let rev = 0
  async function write(action,body) {
    t.mock.timers.tick(301)
    const r = await invoke('act',{rev:rev++,action,...body},leader.token,leader.self.id)
    assert.equal(r.status,200,await r.clone().text())
    return r.json()
  }
  for(const [x,z,skill] of [[0,0,'dawn'],[-40,-32,'dusk'],[40,32,'dawn']]) {
    db.prepare('UPDATE players SET x=?,z=? WHERE id=?').run(x,z,leader.self.id)
    await write('train',{member:'Runekeeper',skill})
    await write('party',{party:['Runekeeper']})
    await write('assign',{member:'Runekeeper',controller:rk.self.id})
    const dropped = await write('party',{party:[]})
    assert.deepEqual(dropped.tactics.controllers,{})
    assert.equal(dropped.tactics.training.Runekeeper,skill)
    const attempt = await invoke('companion',{captain:leader.self.id,rev,action:'rest'},rk.token,rk.self.id)
    assert.equal(attempt.status,403)
  }
})

test('one guest in two parties retains the latest real decision across old retries and captain cover', async t => {
  const {db,invoke,reopen} = clockWorld(t)
  const join = async (name,role,party) => (await invoke('join',{name,role,party})).json()
  const guest = await join('Runekeeper','seer',[])
  const a = await join('First','warden',['Runekeeper'])
  const b = await join('Second','warden',['Runekeeper'])
  async function command(cap,op,body,who=cap) {
    t.mock.timers.tick(301)
    const response = await invoke(op,op==='companion'?{...body,captain:cap.self.id}:body,who.token,who.self.id)
    assert.equal(response.status,200,await response.clone().text())
    return response.json()
  }
  for(const [cap,target,skill] of [[a,'e-0','dawn'],[b,'e-40','dusk']]) {
    db.prepare("UPDATE players SET level=5,xp=200,hp=12,sigil='stone' WHERE id=?").run(cap.self.id)
    await command(cap,'act',{action:'assign',rev:0,member:'Runekeeper',controller:guest.self.id})
    await command(cap,'act',{action:'train',rev:1,member:'Runekeeper',skill})
    const {x,z} = db.prepare('SELECT x,z FROM enemies WHERE id=?').get(target)
    db.prepare('UPDATE players SET x=?,z=? WHERE id=?').run(x,z,cap.self.id)
    if (skill==='dusk') db.prepare('INSERT INTO elite_counters(enemy,phase) VALUES(?,2)').run(target)
    await command(cap,'act',{action:'engage',rev:2,target,opener:'Runekeeper'})
    await command(cap,'companion',{action:'mark',rev:3,target},guest)
  }
  reopen()
  await command(a,'companion',{action:'mark',rev:3,target:'e-0'},guest)
  const look = async h => (await invoke('look',{},h.token,h.self.id)).json()
  assert.deepEqual((await look(guest)).tactics.lastRune,{skill:'dusk',amount:3})
  assert.equal((await look(a)).lastPartyRune.skill,'dawn')
  assert.equal((await look(a)).tactics.lastRune,undefined)
  await command(a,'act',{action:'flee',rev:4})
  db.prepare('UPDATE players SET x=15,z=-14 WHERE id=?').run(a.self.id)
  await command(a,'act',{action:'engage',rev:5,target:'e-1',opener:'Runekeeper'})
  await command(a,'act',{action:'mark',rev:6,target:'e-1'})
  assert.equal((await look(a)).tactics.lastRune.skill,'dawn')
  assert.equal((await look(guest)).tactics.lastRune.skill,'dusk')
})

async function shieldRoom(t, target = 'e-40') {
  const {db,invoke,reopen} = clockWorld(t)
  const join = async name => (await invoke('join',{name,role:'warden',party:[]})).json()
  const [caller,helper,other] = await Promise.all(['Caller','Helper','Third'].map(join))
  const {x,z} = db.prepare('SELECT x,z FROM enemies WHERE id=?').get(target)
  db.prepare('UPDATE players SET x=?,z=?').run(x,z)
  async function play(h,body,status=200,pin=h.self.id) {
    const r = await invoke('act',body,h.token,pin)
    const data = await r.json()
    assert.equal(r.status,status,data.error)
    return data
  }
  const look = async h => (await invoke('look',{},h.token,h.self.id)).json()
  const watch = async h => (await invoke('watch',{id:h.self.id,replay:true})).json()
  const tick = (ms=301) => t.mock.timers.tick(ms)
  for (const h of [caller,helper,other]) await play(h,{action:'engage',rev:0,target})
  tick()
  await play(caller,{action:'strike',rev:1,target})
  tick()
  const ask = {action:'mark',rev:2,target,guardCall:'ask',shieldQuote:(await look(caller)).tactics.shield.quotes.mark}
  return {caller,helper,other,play,look,watch,tick,ask,db,target,reopen,invoke}
}

test('a Shield Call has one winner across concurrent Guards, resumes and altered retries', async t => {
  const {caller,helper,other,play,look,watch,tick,ask,db,target,reopen,invoke} = await shieldRoom(t,'e-43')
  db.exec("INSERT INTO bell_contract(player,status) SELECT id,'pinned' FROM players")
  db.prepare("UPDATE parties SET setup='cover' WHERE player<>?").run(caller.self.id)
  const preview = await look(caller)
  assert.deepEqual(preview.tactics.shield.ask,['strike','mark'])
  await play(caller,ask,400,null)
  await play(caller,ask,409,helper.self.id)
  const sent = await play(caller,ask)
  assert.equal(sent.hunts.find(h=>h.id===target).guardCallMs,60000)
  assert.equal(sent.tactics.shield,undefined)
  reopen()
  const answer = (await look(helper)).tactics.shield.answer
  assert.equal(answer.setup,'cover')
  for (const cost of [answer.cost - 1, answer.cost + 1]) {
    await play(helper,{action:'guard',rev:1,guardCall:answer.key,shieldQuote:{damage:0,cost}},409)
    assert.deepEqual((await look(helper)).tactics.shield.answer,answer)
    assert.equal((await look(helper)).self.hp,helper.self.hp)
  }
  const guard = {action:'guard',rev:1,guardCall:answer.key,shieldQuote:{damage:0,cost:answer.cost}}
  assert.equal((await watch(helper)).tactics.shield,undefined)
  assert.ok(!JSON.stringify(await watch(caller)).includes(answer.key))
  await play(caller,{...guard,rev:3},409)
  await play(helper,{...guard,expedition:{startRev:1,startKills:0,battleTarget:target}},409)
  const before = await look(caller)
  // Transactions serialize in either order. Exactly one responder pays and consumes setup.
  const race = await Promise.all([helper,other].map(h=>invoke('act', guard, h.token, h.self.id)))
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409])
  const [winner,loser] = race[0].ok?[helper,other]:[other,helper]
  const won = await look(winner), lost = await look(loser)
  assert.equal(won.self.rev,2)
  assert.equal(won.self.hp,winner.self.hp-answer.cost)
  assert.equal(won.battle.setup,undefined)
  assert.equal(won.hunts.find(h=>h.id===target).creditMs,0)
  assert.equal(won.tactics.huntHall.guarded,true)
  assert.equal(lost.self.rev,1)
  assert.equal(lost.self.hp,loser.self.hp)
  assert.equal(lost.battle.setup,'cover')
  await play(loser,guard,409)
  assert.deepEqual((await look(caller)).self,before.self)
  assert.deepEqual((await look(caller)).battle,before.battle)
  assert.equal((await look(caller)).tactics.huntHall.guarded,false)
  reopen()
  assert.deepEqual((await look(caller)).tactics.shield,{answered:true})
  assert.equal((await watch(caller)).tactics.shield,undefined)
  await play(winner,guard)
  await play(winner,{...guard,shieldQuote:{damage:0,cost:answer.cost+1}},409)
  await play(winner,{...guard,guardCall:crypto.randomUUID()},409)
  await play(winner,{action:'guard',rev:1},409)
  await play(caller,ask)
  await play(caller,{...ask,shieldQuote:{...ask.shieldQuote,damage:ask.shieldQuote.damage+1}},409)
  const replay = (await watch(winner)).replay
  assert.equal(replay.at(-1).shield,'answered')
  assert.ok(!JSON.stringify(replay).includes(answer.key))
  assert.equal((await watch(caller)).replay.at(-1).shield,'asked')
  tick()
  db.prepare('UPDATE enemies SET hp=1 WHERE id=?').run(target)
  await play(loser,{action:'strike',rev:1,target})
  assert.equal((await look(caller)).tactics.shield.answered,true)
  assert.equal((await look(caller)).battle,null)
  await play(caller,{action:'rest',rev:3})
  assert.equal((await look(caller)).tactics.shield,undefined)
})

for (const boundary of [59999,60000]) test('Shield Call deadline at '+boundary+' ms', async t => {
  const {caller,helper,play,look,tick,ask,target,reopen} = await shieldRoom(t)
  await play(caller,ask)
  const key = (await look(helper)).tactics.shield.answer.key
  tick(boundary)
  reopen()
  const h = await look(helper)
  assert.equal(h.hunts.find(e=>e.id===target).guardCallMs,boundary<60000?1:undefined)
  await play(helper,{action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}},boundary<60000?200:409)
  assert.equal((await look(helper)).self.rev,boundary<60000?2:1)
})

test('Shield eligibility uses capped damage and actual counter costs, and clears on caller departure', async t => {
  const {caller,helper,play,look,tick,ask,db,target} = await shieldRoom(t)
  db.prepare('UPDATE enemies SET hp=8 WHERE id=?').run(target)
  assert.deepEqual((await look(caller)).tactics.shield.ask,['mark'])
  await play(caller,{...ask,action:'strike'},409)
  db.prepare('UPDATE players SET hp=1 WHERE id=?').run(caller.self.id)
  assert.equal((await look(caller)).tactics.shield,undefined)
  await play(caller,ask,409)
  db.prepare('UPDATE players SET hp=80 WHERE id=?').run(caller.self.id)
  await play(caller,ask)
  const {key,cost} = (await look(helper)).tactics.shield.answer
  db.prepare('UPDATE players SET hp=? WHERE id=?').run(cost,helper.self.id)
  assert.equal((await look(helper)).tactics.shield,undefined)
  await play(helper,{action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}},409)
  db.prepare('UPDATE players SET hp=90 WHERE id=?').run(helper.self.id)
  tick()
  await play(caller,{action:'flee',rev:3})
  assert.equal((await look(helper)).hunts.find(e=>e.id===target).guardCallMs,undefined)
  await play(helper,{action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}},409)
  // Ordinary Guard still resolves this charge after the caller has left.
  assert.equal((await play(helper,{action:'guard',rev:1})).self.hp,90-cost)
})

test('linked seats cannot open or answer calls, while an unlinked slot in a linked party can', async t => {
  const {caller,helper,play,look,ask,db,invoke,target,tick} = await shieldRoom(t)
  const guest = await (await invoke('join',{name:'Ironwright',role:'warden'})).json()
  for (const h of [caller,helper]) {
    db.prepare('UPDATE parties SET companions=?,turn=2 WHERE player=?').run('["Ironwright"]', h.self.id)
    db.prepare('INSERT INTO controllers VALUES(?,?,?,0)').run(h.self.id,'Ironwright',guest.self.id)
  }
  assert.equal((await look(caller)).tactics.shield,undefined)
  await play(caller,ask,409)
  db.prepare('UPDATE parties SET turn=3 WHERE player=?').run(caller.self.id)
  await play(caller,ask)
  assert.equal((await look(helper)).tactics.shield,undefined)
  db.prepare('UPDATE parties SET turn=3 WHERE player=?').run(helper.self.id)
  const key = (await look(helper)).tactics.shield.answer.key
  db.prepare('UPDATE parties SET turn=2 WHERE player=?').run(helper.self.id)
  await play(helper,{action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}},409)
  const ready = await (await invoke('await',{captain:helper.self.id,startRev:1,startKills:0,waitMs:1},guest.token,guest.self.id)).json()
  assert.equal(ready.status,'ready')
  assert.ok(!JSON.stringify(ready).includes(key))
  // A normal delegated Guard is still allowed; it spends the charge without acknowledgment.
  tick()
  const response = await invoke('companion',{captain:helper.self.id,rev:1,action:'guard'},guest.token,guest.self.id)
  assert.equal(response.status,200)
  assert.ok(!JSON.stringify(await response.json()).includes(key))
  assert.equal((await look(caller)).tactics.shield,undefined)
  assert.equal((await look(caller)).hunts.find(e=>e.id===target).guardCallMs,undefined)
})

test('a Shield answer adds no recipient to a full direct-credit ledger', async t => {
  const {caller,helper,other,play,look,tick,ask,db,invoke,target} = await shieldRoom(t)
  const paid = [caller.self.id,other.self.id]
  tick(30000)
  for(let i=0;i<30;i++) paid.push((await (await invoke('join',{name:'Hunter '+i,role:'seer'})).json()).self.id)
  const hit = db.prepare('INSERT OR REPLACE INTO hits VALUES(?,?,?)')
  for(const id of paid) hit.run(target,id,Date.now())
  await play(caller,ask)
  const key = (await look(helper)).tactics.shield.answer.key
  await play(helper,{action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}})
  tick()
  db.prepare('UPDATE enemies SET hp=1 WHERE id=?').run(target)
  await play(other,{action:'strike',rev:1,target})
  const rewarded = db.prepare('SELECT id FROM players WHERE xp=140 AND kills=1').all().map(p=>p.id)
  assert.deepEqual(rewarded.sort(),paid.sort())
  assert.equal((await look(helper)).self.xp,0)
})

test('an unrelated finishing attack closes a Shield Call across respawn and a fresh charged cycle', async t => {
  const {caller,helper,other,play,look,tick,ask,db,target,reopen} = await shieldRoom(t)
  db.prepare('UPDATE enemies SET hp=10 WHERE id=?').run(target)
  await play(caller,ask)
  const old = (await look(helper)).tactics.shield.answer.key
  const guard = {action:'guard',rev:1,guardCall:old,shieldQuote:{damage:0,cost:6}}
  const finish = await play(other,{action:'strike',rev:1,target})
  assert.equal(finish.battle,null)
  await play(helper,guard,409)
  tick(20000)
  reopen()
  await play(helper,{action:'engage',rev:1,target})
  await play(caller,{action:'engage',rev:3,target})
  tick()
  await play(caller,{action:'strike',rev:4,target})
  tick()
  await play(caller,{...ask,rev:5,shieldQuote:(await look(caller)).tactics.shield.quotes.mark})
  const fresh = (await look(helper)).tactics.shield.answer
  assert.notEqual(fresh.key,old)
  await play(helper,{...guard,rev:2},409)
  assert.equal((await look(helper)).tactics.shield.answer.key,fresh.key)
  assert.ok(!(await look(caller)).tactics.shield?.answered)
  const result = await play(helper,{...guard,rev:2,guardCall:fresh.key})
  assert.equal(result.self.hp,90-fresh.cost)
})

test('a claim with the wrong captain pin or wrong action cannot spend the open call', async t => {
  const {caller,helper,other,play,look,ask,db,target} = await shieldRoom(t)
  await play(caller,ask)
  const {key} = (await look(helper)).tactics.shield.answer
  const before = await look(helper)
  await play(helper,{action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}},400,null)
  await play(helper,{action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}},409,caller.self.id)
  await play(helper,{action:'strike',rev:1,target,guardCall:key,shieldQuote:{damage:0,cost:6}},409)
  assert.deepEqual((await look(helper)).self,before.self)
  db.prepare('UPDATE parties SET target=? WHERE player=?').run('e-39',other.self.id)
  await play(other,{action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}},409)
  assert.equal((await look(helper)).tactics.shield.answer.key,key)
})

test('two Shield answers racing an ordinary Strike never reserve or cancel the Strike', async t => {
  const {caller,helper,other,play,look,watch,tick,ask,invoke,target} = await shieldRoom(t)
  await play(caller,ask)
  const {key,cost} = (await look(helper)).tactics.shield.answer
  tick()
  const guard = {action:'guard',rev:1,guardCall:key,shieldQuote:{damage:0,cost:6}}
  const submit = (h,body) => invoke('act',body,h.token,h.self.id)
  const [first,strike,second] = await Promise.all([
    submit(helper,guard), submit(caller,{action:'strike',rev:3,target}), submit(other,guard)
  ])
  assert.equal(strike.status,200)
  assert.equal((await look(caller)).self.rev,4)
  const guards = [first,second]
  assert.ok(guards.filter(r=>r.ok).length<=1)
  for(const [i,h] of [helper,other].entries()) {
    const accepted = guards[i].ok
    assert.equal(guards[i].status,accepted?200:409)
    const state = await look(h)
    assert.deepEqual([state.self.rev,state.self.hp],accepted?[2,90-cost]:[1,90])
    assert.equal((await watch(h)).replay.filter(e=>e.shield==='answered').length,Number(accepted))
  }
  assert.ok(!(await look(caller)).tactics.shield?.answered)
})

test('a whole counter cycle at the same caller revision invalidates a Vanguard Shield Call quote', async t => {
  const {db,invoke} = clockWorld(t)
  async function captain(name) {
    const {self,token} = await (await invoke('join',{name,role:'warden',party:[]})).json()
    const look = async () => (await invoke('look',{},token,self.id)).json()
    async function act(action,params={},status=200) {
      t.mock.timers.tick(301)
      const rev = (await look()).self.rev
      const r = await invoke('act',{action,rev,...params},token,self.id)
      const result = await r.json()
      assert.equal(r.status,status,result.error)
      return result
    }
    return {id:self.id,look,act}
  }
  const a = await captain('Marshal'), b = await captain('Aegis'), target = 'e-40'
  db.prepare('UPDATE players SET level=3,xp=100 WHERE id=?').run(a.id)
  await a.act('attune',{sigil:'bloom'})
  await a.act('train',{member:'Marshal',skill:'vanguard',drill:(await a.look()).tactics.firstCommand.basis})
  for (const h of [a,b]) {
    for (const [x,z] of [[-11,-4],[-22,-5],[-34,-5],[-45.6,-2]]) await h.act('move',{x,z})
    await h.act('engage',{target})
  }
  await b.act('guard')
  const before = await a.look()
  const quote = before.tactics.shield.quotes.strike
  assert.equal(quote.cost,6)
  for (let i=0;i<3;i++) await b.act('strike',{target})
  const fresh = (await a.look()).tactics.shield.quotes.strike
  assert.equal(fresh.cost,12)
  for (const shieldQuote of [quote,{...fresh,damage:fresh.damage+1}]) {
    await a.act('strike',{rev:before.self.rev,target,guardCall:'ask',shieldQuote},409)
    assert.deepEqual((await a.look()).self,before.self)
    assert.equal((await b.look()).tactics.shield?.answer,undefined)
  }
  const accepted = await a.act('strike',{rev:before.self.rev,target,guardCall:'ask',shieldQuote:fresh})
  assert.equal(accepted.self.hp,before.self.hp-fresh.cost)
})

test('sigil moments use the committed captain ledger across delegation, retries, flee and respawn', async t => {
  const {db,invoke,reopen} = clockWorld(t)
  const join = async (name,role,party) => (await invoke('join',{name,role,party})).json()
  const cap = await join('Private alias','warden',['Aegis'])
  const guest = await join('Aegis','warden',[])
  const watch = async h => (await invoke('watch',{id:h.self.id,replay:true})).json()
  const look = async h => (await invoke('look',{},h.token,h.self.id)).json()
  const send = async (who,op,body,status=200) => {
    t.mock.timers.tick(301)
    const r = await invoke(op,body,who.token,who.self.id)
    const data = await r.json()
    assert.equal(r.status,status,data.error)
    return data
  }
  const act = (action,params,rev) => send(cap,'act',{action,rev,...params})
  assert.equal((await watch(cap)).sigilRecord,undefined)
  db.exec('UPDATE players SET level=4,xp=150')
  await send(guest,'act',{action:'attune',sigil:'ember',rev:0})
  await act('attune',{sigil:'stone'},0)
  await act('assign',{member:'Aegis',controller:guest.self.id},1)
  const target = 'e-0'
  await act('engage',{target,opener:'Aegis'},2)
  const cmd = {action:'mark',target,rev:3,captain:cap.self.id}
  await send(guest,'companion',cmd)
  await send(guest,'companion',cmd)
  reopen()
  const record = (await watch(cap)).sigilRecord
  assert.deepEqual(record.choice,{sigil:'stone',level:4,rev:1})
  assert.deepEqual(record.moments,[{rev:4,seat:'Aegis',foe:'wraith 1',sigil:'stone',action:'mark',hp:89,counter:1}])
  assert.deepEqual((await look(cap)).sigilRecord,record)
  assert.deepEqual((await look(guest)).sigilRecord.moments,[])
  await act('flee',{},4)
  await act('engage',{target},5)
  await act('guard',{},6)
  assert.deepEqual((await watch(cap)).sigilRecord,record)
  // Another captain finishes the shared foe. Passive XP cannot invent a moment.
  const ally = await join('Finisher','warden',[])
  db.prepare('UPDATE enemies SET hp=1 WHERE id=?').run(target)
  await send(ally,'act',{action:'engage',target,rev:0})
  await send(ally,'act',{action:'strike',target,rev:1})
  assert.deepEqual((await watch(cap)).sigilRecord,record)
  t.mock.timers.tick(20001)
  await act('engage',{target},7)
  await act('guard',{},8)
  assert.equal((await watch(cap)).sigilRecord.moments[1].seat,'Leader')
  assert.equal((await watch(cap)).sigilRecord.moments.length,2)
  const publicData = await watch(cap)
  assert.ok(publicData.replay.every(entry=>!('enemyLife' in entry)))
  assert.ok(publicData.players.every(player=>!('sigilRecord' in player)))
})

test('bounded sigil history survives replay eviction and separates Ember finishes, Bloom healing and death', async t => {
  const {db,invoke} = clockWorld(t)
  const cap = await (await invoke('join',{name:'Private',role:'warden',party:[]})).json()
  const watch = async () => (await invoke('watch',{id:cap.self.id,replay:true})).json()
  let rev = 0
  async function act(action,params={}) {
    t.mock.timers.tick(3100)
    const r = await invoke('act',{action,rev,...params},cap.token,cap.self.id)
    assert.equal(r.status,200,await r.clone().text())
    rev++
    return r.json()
  }
  const hp = n => db.prepare('UPDATE players SET hp=? WHERE id=?').run(n,cap.self.id)
  db.exec('UPDATE players SET level=2,xp=50')
  await act('attune',{sigil:'ember'})
  for (let i=0;i<26;i++) await act('rest')
  assert.deepEqual((await watch()).sigilRecord.choice,{sigil:'ember',level:2,rev:1})
  assert.ok((await watch()).replay.every(e=>e.action!=='attune'))
  await act('engage',{target:'e-0'})
  db.exec("UPDATE enemies SET hp=2 WHERE id='e-0'")
  await act('strike',{target:'e-0'})
  const finish = (await watch()).sigilRecord.moments[0]
  assert.deepEqual([finish.damage,finish.finished,finish.foe],[2,true,'wraith 1'])
  await act('attune',{sigil:'bloom'})
  hp(20)
  await act('rest')
  await act('rest')
  assert.equal((await watch()).sigilRecord.moments.length,2)
  const field = (await watch()).sigilRecord.moments[1]
  assert.deepEqual([field.foe,field.heal,field.hp],[null,22,42])
  hp(80)
  await act('rest')
  hp(0)
  await act('rest')
  assert.deepEqual((await watch()).sigilRecord.moments[1],field)
  db.exec("UPDATE players SET x=15,z=-14,hp=40")
  await act('engage',{target:'e-1'})
  await act('rest')
  const bloom = (await watch()).sigilRecord.moments.at(-1)
  assert.equal(bloom.heal,22)
  assert.ok(bloom.hp<62)
  await act('flee')
  hp(90)
  await act('attune',{sigil:'stone'})
  await act('engage',{target:'e-0'})
  hp(1)
  await act('guard')
  const rows = (await watch()).sigilRecord.moments
  assert.deepEqual(rows.map(m=>m.sigil),['bloom','bloom','stone'])
  assert.deepEqual([rows.at(-1).hp,rows.at(-1).counter],[0,1])
})

test('identical captain-led turns on a linked seat expose identical sigil facts across private rune lessons', async t => {
  const {db,invoke} = clockWorld(t)
  const guest = await (await invoke('join',{name:'Runekeeper',role:'seer',party:[]})).json()
  const results = []
  for (const skill of ['dawn','dusk']) {
    const cap = await (await invoke('join',{name:'Unlisted captain '+skill,role:'warden',party:['Runekeeper']})).json()
    db.prepare('UPDATE players SET level=5,xp=200 WHERE id=?').run(cap.self.id)
    let rev = 0
    async function act(action,params) {
      t.mock.timers.tick(301)
      const r = await invoke('act',{action,rev,...params},cap.token,cap.self.id)
      assert.equal(r.status,200,await r.clone().text())
      rev++
    }
    await act('attune',{sigil:'ember'})
    await act('assign',{member:'Runekeeper',controller:guest.self.id})
    await act('train',{member:'Runekeeper',skill})
    t.mock.timers.tick(20001)
    await act('engage',{target:'e-0',opener:'Runekeeper'})
    // Identical Strike for either lesson, using captain fallback on a linked seat.
    db.exec("UPDATE enemies SET hp=10,until=0,marked=0 WHERE id='e-0'")
    await act('strike',{target:'e-0'})
    const old = (await (await invoke('watch',{id:cap.self.id})).json()).sigilRecord
    await act('party',{party:[]})
    const owner = await (await invoke('look',{},cap.token,cap.self.id)).json()
    assert.deepEqual(owner.sigilRecord,old)
    results.push(old)
  }
  assert.deepEqual(results[0],results[1])
  assert.deepEqual(results[0].moments,[{rev:5,seat:'Runekeeper',foe:'wraith 1',sigil:'ember',
    action:'strike',hp:90,damage:10,finished:true}])
  assert.equal((await (await invoke('look',{},guest.token,guest.self.id)).json()).sigilRecord,undefined)
})

test('a rival finish and a respawn change actual road contact after inspection', async t => {
  const { db, invoke, reopen } = clockWorld(t)
  const join = async name => (await invoke('join', {name,role:'warden',party:[]})).json()
  const hero = await join('Walker'), rival = await join('Rival')
  const goal = hunts.find(h => h.id === 'e-43')
  // Isolate an eastbound 12 m segment outside town.
  const x = goal.x-40, z = goal.z
  db.prepare('UPDATE players SET x=?,z=?').run(x,z)
  db.prepare('UPDATE enemies SET hp=0,until=?').run(Date.now()+90000)
  db.prepare('UPDATE enemies SET hp=maxHp,until=0 WHERE id=?').run(goal.id)
  function place(id,dx,dz,hp,until=0) {
    const phase = Date.now()/15000 + Number(id.slice(2))
    db.prepare('UPDATE enemies SET x=?,z=?,hp=?,until=? WHERE id=?').run(
      x+dx-Math.cos(phase),z+dz-Math.sin(phase),hp,until,id)
  }
  place('e-0',7,0,1)
  place('e-1',6,5.8,20)
  const inspect = async () => (await invoke('look',{},hero.token)).json()
  const watch = async () => (await invoke('watch',{id:hero.self.id,replay:true})).json()
  async function act(player,args) {
    const res = await invoke('act',args,player.token,player.self.id)
    assert.equal(res.status,200, await res.clone().text())
    return res.json()
  }
  const hint = (await inspect()).tactics.crossings[goal.id]
  assert.equal(hint.foe,'e-0')
  await act(rival,{action:'engage',target:'e-0',rev:0})
  t.mock.timers.tick(301)
  assert.equal((await act(rival,{action:'strike',target:'e-0',rev:1})).self.kills,1)
  const command = {action:'move',...hint.direct,rev:0}
  assert.equal((await act(hero,command)).battle,null)
  reopen()
  await act(hero,command)
  let replay = (await watch()).replay
  assert.equal(replay.length,1)
  assert.deepEqual(replay[0].pass,{id:'e-1',distance:5.8})

  t.mock.timers.tick(301)
  place('e-2',18,0,0,Date.now()+1)
  assert.equal((await inspect()).tactics.crossings?.[goal.id],undefined)
  t.mock.timers.tick(1)
  const result = await act(hero,{action:'move',x:x+24,z,rev:1})
  assert.equal(result.battle.target,'e-2')
  assert.equal(result.battle.turn,1)
  assert.ok(result.self.x < x+18)
  assert.equal((await watch()).replay.at(-1).pass,undefined)
  t.mock.timers.tick(301)
  await act(hero,{action:'flee',rev:2})
  db.prepare('UPDATE players SET hp=0,x=?,z=? WHERE id=?').run(x,z,hero.self.id)
  t.mock.timers.tick(3001)
  await act(hero,{action:'rest',rev:3})
  replay = (await watch()).replay
  assert.deepEqual(replay.slice(-2).map(e => [e.action,e.pass]),[['flee',undefined],['rest',undefined]])
})

test('Watchfire belongs to one eligible save, stays private and retires its expedition on change', async t => {
  const { db, invoke, reopen } = clockWorld(t)
  const join = async (fields = {}) =>
    (await invoke('join', { name: 'Marshal', role: 'warden', party: [], ...fields })).json()
  const hero = await join({ party: ['Ironwright'] })
  const twin = await join()
  const guest = await join({ name: 'Ironwright' })
  const impostors = [
    await join({ name: 'Stranger' }), await join({ role: 'ranger' }), await join({ party: undefined })
  ]
  const id = hero.self.id
  const inspect = async (p = hero) => (await invoke('look', {}, p.token, p.self.id)).json()
  const train = { action: 'train', rev: 0, watchfire: 'flare' }
  const act = (body, p = hero) => invoke('act', body, p.token, p.self.id)
  const edit = (sql) => db.prepare('UPDATE players SET ' + sql + ' WHERE id=?').run(id)
  db.exec('UPDATE players SET xp=99,level=2')
  assert.equal((await inspect()).tactics.watchfire, undefined)
  assert.equal((await act(train)).status, 409)
  db.exec('UPDATE players SET xp=100,level=3')
  for (const p of impostors) {
    assert.equal((await inspect(p)).tactics.watchfire, undefined)
    assert.equal((await act(train, p)).status, 409)
  }
  assert.equal((await invoke('act', train, hero.token)).status, 400)
  assert.equal((await invoke('act', train, hero.token, twin.self.id)).status, 409)
  for (const pos of ['x=7', 'x=0,hp=0']) {
    edit(pos)
    assert.equal((await inspect()).tactics.watchfire, undefined)
    assert.equal((await act(train)).status, 409)
  }
  for (const pos of ['x=-40,z=-32', 'x=40,z=32', 'x=0,z=0']) {
    edit('hp=80,' + pos)
    const view = await inspect()
    assert.deepEqual(view.tactics.watchfire, { kind: null, learnedRev: null, canTrain: true, formation: {} })
    assert.ok(view.tactics.legalActions.includes('train'))
  }
  assert.equal((await act({ action: 'assign', rev: 0, member: 'Ironwright', controller: guest.self.id })).status, 200)
  const original = { ...train, rev: 1 }
  assert.equal((await act(original)).status, 429)
  assert.equal((await inspect()).tactics.watchfire, undefined)
  t.mock.timers.tick(300)
  const window = { startRev: 1, startKills: 0 }
  assert.equal((await act({ ...original, expedition: { ...window, battleTarget: null } })).status, 409)
  const learned = await act(original)
  assert.equal(learned.status, 200)
  assert.equal((await learned.json()).tactics.watchfire, undefined)
  assert.deepEqual((await inspect()).tactics.watchfire,
    { kind: 'flare', learnedRev: 2, canTrain: false, formation: {} })
  assert.equal((await inspect(twin)).tactics.watchfire.kind, null)
  assert.equal((await inspect(guest)).tactics.watchfire.kind, null)
  for (const p of [hero, guest]) {
    const ended = await (await invoke('await', { ...window, captain: id, waitMs: 1 }, p.token, p.self.id)).json()
    assert.equal(ended.reason, 'training_changed')
  }
  reopen()
  t.mock.timers.tick(300)
  assert.equal((await act(original)).status, 200)
  assert.equal((await act({ ...original, watchfire: 'shelter' })).status, 409)
  assert.equal((await act({ ...train, rev: 2 })).status, 409)
  assert.equal((await act({ ...train, rev: 2, watchfire: 'shelter' })).status, 200)
  t.mock.timers.tick(300)
  assert.equal((await act({ action: 'party', party: [], rev: 3 })).status, 200)
  t.mock.timers.tick(300)
  assert.equal((await act(original)).status, 200)
  const current = await inspect()
  assert.deepEqual(current.tactics.watchfire, { kind: 'shelter', learnedRev: 3, canTrain: true, formation: {} })
  assert.equal(current.self.rev, 4)
  assert.equal(current.self.xp, 100)
  const replay = await (await invoke('watch', { id, replay: true })).json()
  assert.equal(replay.replay.filter(e => e.action === 'train').length, 2)
  assert.doesNotMatch(JSON.stringify(replay), /watchfire|learnedRev|flare|shelter/i)
})

test('only the active owner can use a reviewed Watchfire Guard within the marked window', async t => {
  const {db,invoke,reopen} = clockWorld(t)
  const join = async (name,party) => (await invoke('join',{name,role:'warden',party})).json()
  const captain = await join('Marshal',['Ironwright']), guest = await join('Ironwright',[])
  const owner = captain.self.id, pilot = guest.self.id, target = 'e-40'
  const read = async (op,body,p=captain) => (await invoke(op,body,p.token,p.self.id)).json()
  const look = () => read('look',{})
  const watch = () => read('watch',{id:owner,replay:true})
  const act = (cmd,p=captain) => invoke('act',cmd,p.token,p.self.id)
  const playGuest = cmd => invoke('companion',{captain:owner,...cmd},guest.token,pilot)
  db.exec('UPDATE players SET xp=150,level=4')
  assert.equal((await look()).tactics.watchfire.kind,null)
  db.prepare("INSERT INTO watchfire VALUES(?,'shelter',0)").run(owner)
  db.prepare("INSERT INTO watchfire VALUES(?,'flare',0)").run(pilot)
  assert.equal((await look()).tactics.watchfire.canTrain,true)
  assert.equal((await act({action:'assign',rev:0,member:'Ironwright',controller:pilot})).status,200)
  db.exec("UPDATE players SET x=(SELECT x FROM enemies WHERE id='e-40'),z=(SELECT z FROM enemies WHERE id='e-40')")
  db.prepare('INSERT INTO elite_counters(enemy,phase) VALUES(?,2)').run(target)
  db.prepare('UPDATE enemies SET marked=? WHERE id=?').run(Date.now()+8300,target)
  t.mock.timers.tick(300)
  assert.equal((await act({action:'engage',target,opener:'Ironwright',rev:1})).status,200)
  const basis = async () => (await watch()).enemies.find(e=>e.id===target).forecast.guardBasis
  const proposal = async () => ({action:'guard',rev:2,signal:{...await basis(),kind:'flare',learnedRev:0}})
  const original = await proposal()
  assert.deepEqual(Object.keys(original.signal).sort(),
    ['binding','captain','cost','hp','kind','learnedRev','rev','target'].sort())
  const expedition = { startRev: 2, startKills: 0, battleTarget: target }
  const badSignal = { ...original.signal, binding: '0'.repeat(64) }
  const invalid = await playGuest({ ...original, signal: badSignal, expedition })
  assert.equal(invalid.status, 409)
  assert.equal((await invalid.json()).replan, undefined)
  const cooling = await playGuest({ ...original, expedition })
  assert.equal(cooling.status, 429)
  assert.equal((await cooling.json()).replan, true)
  const stable = await basis()
  db.prepare("UPDATE watchfire SET kind='shelter' WHERE player=?").run(pilot)
  assert.deepEqual(await basis(),stable)
  db.prepare("UPDATE watchfire SET kind='flare',learnedRev=1 WHERE player=?").run(pilot)
  t.mock.timers.tick(7999)
  assert.deepEqual(await basis(),stable)
  assert.equal((await playGuest(original)).status,409)
  original.signal.learnedRev=1
  t.mock.timers.tick(1)
  assert.notEqual((await basis()).binding,stable.binding)
  assert.equal((await playGuest(original)).status,409)
  const cmd = await proposal()
  cmd.signal.learnedRev=1
  assert.equal((await act(cmd)).status,409) // even the authenticated captain cannot spend it
  assert.equal((await invoke('companion',{...cmd,captain:owner},guest.token,owner)).status,409)
  assert.equal((await playGuest(cmd)).status,200)
  const took = (await watch()).replay.at(-1)
  assert.equal(took.signal,'flare')
  assert.equal(took.response.damage,cmd.signal.cost)
  assert.equal(db.prepare('SELECT marked FROM enemies WHERE id=?').get(target).marked,Date.now()+8000)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hits').get().n,0)
  assert.equal(db.prepare('SELECT rev FROM players WHERE id=?').get(pilot).rev,0)
  reopen()
  assert.equal((await playGuest(cmd)).status,200)
  assert.equal((await playGuest({...cmd,signal:{...cmd.signal,cost:0}})).status,409)
  const replay = (await watch()).replay
  assert.equal(replay.filter(e=>e.signal).length,1)
  assert.deepEqual(replay.at(-1),took)
  db.prepare('UPDATE controllers SET granted=99 WHERE captain=?').run(owner)
  assert.equal((await playGuest(cmd)).status,409)
  db.prepare('DELETE FROM controllers WHERE captain=?').run(owner)
  assert.equal((await playGuest(cmd)).status,403)
  t.mock.timers.tick(7999)
  assert.equal((await look()).enemies.find(e=>e.id===target).markedMs,1)
  t.mock.timers.tick(1)
  assert.equal((await look()).enemies.find(e=>e.id===target).markedMs,0)
})

test('Watchfire can never combine with a shield answer, targeted Guard or another lesson', async () => {
  const {actSchema,companionSchema} = await import('./world.mjs')
  const captain = 'p-00000000-0000-0000-0000-000000000001'
  const signal = {kind:'shelter',learnedRev:4,captain,rev:7,target:'e-43',hp:40,cost:6,binding:'0'.repeat(64)}
  const guard = {action:'guard',rev:7,signal}
  assert.ok(actSchema.safeParse(guard).success)
  assert.ok(companionSchema.safeParse({...guard,captain}).success)
  for (const extra of [{action:'rest'},{target:'e-43'},{signal:{...signal,other:true}},
    {guardCall:'00000000-0000-4000-8000-000000000001',shieldQuote:{damage:0,cost:6}}]) {
    assert.ok(!actSchema.safeParse({...guard,...extra}).success)
    assert.ok(!companionSchema.safeParse({...guard,...extra,captain}).success)
  }
  const train = {action:'train',rev:1,watchfire:'flare'}
  assert.ok(actSchema.safeParse(train).success)
  for (const extra of [{signal},{member:'Ironwright'},{skill:'cover'},{controller:captain},{action:'guard'}])
    assert.ok(!actSchema.safeParse({...train,...extra}).success)
})

test('a personal Guard never creates direct credit; a rival finisher earns the ordinary trophy and XP', async t => {
  const {db,invoke} = clockWorld(t)
  const join = async name => (await invoke('join',{name,role:'warden',party:[]})).json()
  const captain = await join('Marshal'), rival = await join('Ironwright')
  const target = 'e-40', id = captain.self.id
  const read = async () => (await invoke('look',{},captain.token,id)).json()
  const act = (p,body) => invoke('act',body,p.token,p.self.id)
  db.exec("UPDATE players SET level=4,xp=150,x=(SELECT x FROM enemies WHERE id='e-40'),z=(SELECT z FROM enemies WHERE id='e-40')")
  db.prepare("INSERT INTO watchfire VALUES(?,'flare',0)").run(id)
  db.prepare("INSERT INTO elite_counters(enemy,phase) VALUES(?,2)").run(target)
  db.prepare("UPDATE enemies SET hp=1 WHERE id=?").run(target)
  assert.equal((await act(captain,{action:'engage',rev:0,target})).status,200)
  assert.equal((await act(rival,{action:'engage',rev:0,target})).status,200)
  t.mock.timers.tick(301)
  const basis = (await read()).enemies.find(e=>e.id===target).forecast.guardBasis
  const cmd = {action:'guard',rev:1,signal:{...basis,kind:'flare',learnedRev:0}}
  assert.equal((await act(captain,cmd)).status,200)
  assert.equal(db.prepare('SELECT count(*) AS n FROM hits').get().n,0)
  const finished = await (await act(rival,{action:'strike',target,rev:1})).json()
  assert.deepEqual([finished.self.xp,finished.self.kills],[290,1])
  assert.deepEqual([(await read()).self.xp,(await read()).self.kills],[150,0])
  assert.equal((await read()).battle,null)
  assert.equal(db.prepare('SELECT marked FROM enemies WHERE id=?').get(target).marked,0)
  t.mock.timers.tick(20001)
  await act(captain,{action:'engage',rev:2,target})
  t.mock.timers.tick(301)
  assert.equal((await act(captain,{...cmd,rev:3})).status,409)
  assert.equal((await read()).self.rev,3)
})

test('Watchfire quotes and immediate openers require an effective Guard on the actual seat', async t => {
  const {db,invoke} = clockWorld(t)
  const join = async (name,party) => (await invoke('join',{name,role:'warden',party})).json()
  const cap = await join('Marshal',['Ironwright']), pilot = await join('Ironwright',[])
  const rival = await join('Watchtower',[])
  const id = cap.self.id, guestId = pilot.self.id, target = 'e-40'
  const inspect = async () => (await invoke('look',{},cap.token,id)).json()
  const watch = async () => (await invoke('watch',{id})).json()
  const asCap = args => invoke('act',args,cap.token,id)
  const asGuest = args => invoke('companion',{...args,captain:id},pilot.token,guestId)
  const read = s => s.enemies.find(e => e.id === target).forecast
  db.exec("UPDATE players SET level=4,xp=150,x=(SELECT x FROM enemies WHERE id='e-40'),z=(SELECT z FROM enemies WHERE id='e-40')")
  db.prepare("INSERT INTO watchfire VALUES(?,'flare',0),(?,'shelter',0)").run(id,guestId)
  db.prepare("UPDATE parties SET marshal='vanguard' WHERE player=?").run(id)
  db.prepare("INSERT INTO controllers VALUES(?,'Ironwright',?,0)").run(id,guestId)
  const rivalAct = args => invoke('act',args,rival.token,rival.self.id)
  assert.deepEqual((await inspect()).tactics.watchfire.formation[target],{turn:3,openers:['Marshal']})
  assert.equal((await rivalAct({action:'engage',rev:0,target})).status,200)
  for (const rev of [1,2]) {
    t.mock.timers.tick(301)
    assert.equal((await rivalAct({action:'guard',rev})).status,200)
  }
  db.prepare('UPDATE enemies SET hp=hp-1 WHERE id=?').run(target)
  assert.deepEqual((await inspect()).tactics.watchfire.formation[target],{turn:1,openers:['Marshal']})
  db.prepare('UPDATE enemies SET hp=maxHp WHERE id=?').run(target)
  const formation = (await inspect()).tactics.watchfire.formation[target]
  const engaged = await (await asCap({action:'engage',rev:0,target})).json()
  const forecast = read(engaged)
  assert.equal(forecast.attackCounterDamage,6)
  assert.equal(forecast.guardedDamage,6)
  assert.equal(forecast.guardBasis,undefined)
  assert.equal(read(await watch()).guardBasis,undefined)
  assert.deepEqual(formation,{turn:1,openers:[]})

  // A damaged guardian removes Vanguard's full-HP discount. Both projections
  // offer the same quote, and the original captain can actually spend it.
  db.prepare('UPDATE enemies SET hp=hp-1 WHERE id=?').run(target)
  const basis = read(await inspect()).guardBasis
  assert.ok(basis)
  assert.deepEqual(read(await watch()).guardBasis,basis)
  t.mock.timers.tick(301)
  assert.equal((await asCap({action:'guard',rev:1,signal:{...basis,kind:'flare',learnedRev:0}})).status,200)

  // At full foe HP again, the assigned Ironwright seat has its own forecast.
  // Marshal's passive must not hide a qualifying guest Guard.
  db.prepare('UPDATE enemies SET hp=maxHp WHERE id=?').run(target)
  db.prepare('UPDATE elite_counters SET phase=2 WHERE enemy=?').run(target)
  const seat = await watch()
  assert.equal(seat.party[seat.battle.slot].name,'Ironwright')
  const guestBasis = read(seat).guardBasis
  assert.ok(guestBasis)
  assert.deepEqual(read(await inspect()).guardBasis,guestBasis)
  const cmd = {action:'guard',rev:2,signal:{...guestBasis,kind:'shelter',learnedRev:0}}
  t.mock.timers.tick(301)
  assert.equal((await asCap(cmd)).status,409)
  assert.equal((await asGuest(cmd)).status,200)
  assert.equal((await watch()).battle.setup,'cover')
})

test('guest awards survive a restart and retain four personal assists without extra revisions', async (t) => {
  const { db, invoke, reopen } = clockWorld(t)
  const join = async (name, role, party) => (await invoke('join', { name, role, party })).json()
  const c = await join('Marshal', 'warden', ['Pathfinder'])
  const g = await join('Pathfinder', 'ranger', [])
  const captain = c.self.id
  const target = 'e-0'
  const foe = db.prepare('SELECT name FROM enemies WHERE id=?').get(target).name
  const request = async (op, args, hero) => {
    const response = await invoke(op, args, hero.token, hero.self.id)
    assert.equal(response.status, 200, await response.clone().text())
    return response.json()
  }
  let rev = 0
  const cmd = async (action, other = {}) => {
    t.mock.timers.tick(301)
    return request('act', { rev: rev++, action, ...other }, c)
  }
  await cmd('assign', { member: g.self.name, controller: g.self.id })
  const ledger = []
  for (let i = 0; i < 6; i++) {
    t.mock.timers.tick(20_001)
    await cmd('engage', { target })
    await cmd('guard')
    t.mock.timers.tick(301)
    db.prepare('UPDATE enemies SET hp=1,until=0 WHERE id=?').run(target)
    const action = i % 2 ? 'mark' : 'strike'
    const move = { rev: rev++, action, captain, target }
    const turn = () => request('companion', move, g)
    if (i === 2) {
      db.exec(`CREATE TRIGGER interrupt_history BEFORE INSERT ON assist_award
        BEGIN SELECT RAISE(ABORT, 'history interrupted'); END;`)
      await assert.rejects(turn, /history interrupted/)
      assert.equal(db.prepare('SELECT hp FROM enemies WHERE id=?').get(target).hp, 1)
      assert.equal((await request('look', {}, c)).self.kills, 2)
      const own = await request('look', {}, g)
      assert.equal(own.self.xp, 50)
      assert.deepEqual(own.tactics.assists, ledger)
      db.exec('DROP TRIGGER interrupt_history')
    }
    const result = await turn()
    assert.equal(result.self.kills, i + 1)
    assert.equal(result.tactics.assists, undefined)
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM assist_turn').get().n, 0)
    reopen()
    await turn()
    const total = 25 * (i + 1)
    ledger.unshift({ captain, rev: move.rev, action, foe, earned: 25, total })
    if (ledger.length > 4) ledger.pop()
    const own = await request('look', {}, g)
    assert.deepEqual(own.tactics.assists, ledger)
    assert.equal(own.self.rev, 0)
    assert.equal(own.self.kills, 0)
    assert.equal(own.self.xp, total)
    assert.equal(own.self.level, 1 + Math.floor(total / 50))
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM assist_award').get().n, ledger.length)
  }
  t.mock.timers.tick(20_001)
  await cmd('engage', { target })
  await cmd('guard')
  db.prepare('UPDATE enemies SET hp=1,until=0 WHERE id=?').run(target)
  await cmd('strike', { target }) // Captain covers the linked seat.
  assert.deepEqual((await request('look', {}, g)).tactics.assists, ledger)
  const publicView = await (await invoke('watch', { id: g.self.id, replay: true })).json()
  assert.equal(publicView.self.xp, 150)
  assert.equal(publicView.tactics.assists, undefined)
  assert.deepEqual(publicView.replay, [])
})
