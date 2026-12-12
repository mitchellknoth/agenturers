// Keep cards and inspections complete. For a sequence of Bot actions the
// next decision needs local threats and current effects, not the event log.
export function actionBrief(
  { self, nearbyPlayers, enemies, tactics, hunts, party, town, battle, lastPartyRune },
  target
) {
  const nearest = enemies
    .filter((e) => e.hp)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 2)
  const guardians = new Set(hunts.map((h) => h.id))
  return {
    ...(lastPartyRune && { lastPartyRune }),
    self,
    tactics,
    enemies: enemies.filter(
      (e) => e.inRange || e.id === target || guardians.has(e.id) || nearest.includes(e)
    ),
    rallies: hunts
      .filter((h) => h.hp > 0 && h.contributors > 0)
      .map(({ id, x, z, hp, contributors, creditMs, charged, guardCallMs }) => ({
        id,
        x,
        z,
        hp,
        contributors,
        creditMs,
        charged,
        ...(guardCallMs && { guardCallMs })
      })),
    ...(party && { party, town, battle }),
    nearbyPlayers,
    trophies: hunts.filter((h) => h.earned).map((h) => h.id)
  }
}
