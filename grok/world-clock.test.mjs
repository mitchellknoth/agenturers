import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { WorldRoom } from './world.mjs'

// Drive the same SQLite rules while advancing the game clock across lifetimes.
test('enemy and hero respawns, integer levels, admission ceiling and recent contributors', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000000 })
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const room = new WorldRoom({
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
  })
  const invoke = async (op, body, token) =>
    room.fetch(
      new Request('https://room/' + op, {
        method: 'POST',
        headers: token ? { authorization: 'Bearer ' + token } : {},
        body: JSON.stringify(body)
      })
    )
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
  t.mock.timers.tick(3000)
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
