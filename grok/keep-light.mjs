// Roll out this reader before switching on new decisions. Keep it as rollback floor.
export const keepLightOpen = false

export const lightTable = `
  CREATE TABLE IF NOT EXISTS keep_lights(
    seq INTEGER PRIMARY KEY,
    player TEXT NOT NULL UNIQUE,
    placedRev INTEGER NOT NULL,
    generation TEXT NOT NULL UNIQUE,
    result TEXT NOT NULL CHECK(result IN ('waiting','received','answered'))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_waiting_light ON keep_lights(result) WHERE result='waiting';
`

// The latest insert is either a waiting opener or the traveler who answered.
// A later opener starts the next pair without rewriting any completed rows.
export function stand(room) {
  const row = room.first('SELECT generation,result FROM keep_lights ORDER BY seq DESC LIMIT 1')
  if (!row) return { state: 'empty', generation: 'initial' }
  return { state: row.result === 'waiting' ? 'waiting' : 'paired', generation: row.generation }
}

export function lightReview(room, current, hero, mode, now, earned) {
  const result = room.first('SELECT result FROM keep_lights WHERE player=?', hero.id)?.result ?? null
  const eligible =
    keepLightOpen &&
    !result &&
    earned &&
    hero.hp > 0 &&
    hero.ready <= now &&
    mode?.town === 'Cinderwatch' &&
    !mode.battle
  return {
    result,
    offer: eligible
      ? {
          choice: current.state === 'waiting' ? 'answer' : 'leave',
          generation: current.generation,
        }
      : null,
  }
}

// Only called inside the action transaction after identity, revision and receipt checks.
export function placeLight(room, hero, mode, now, light) {
  const current = stand(room)
  const trophy = room.first("SELECT 1 FROM trophies WHERE player=? AND enemy='e-39'", hero.id)
  const { offer } = lightReview(room, current, hero, mode, now, trophy)
  if (!offer || offer.choice !== light.choice || offer.generation !== light.generation) return false
  if (light.choice === 'answer') {
    room.sql.exec("UPDATE keep_lights SET result='received' WHERE result='waiting'")
  }
  room.sql.exec(
    'INSERT INTO keep_lights(player,placedRev,generation,result) VALUES(?,?,?,?)',
    hero.id,
    hero.rev + 1,
    crypto.randomUUID(),
    light.choice === 'answer' ? 'answered' : 'waiting',
  )
  return true
}
