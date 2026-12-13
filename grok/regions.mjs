export const landmarks = [
  ['Cinderwatch', 0, 0],
  ['The Pale Keep', 0, -45],
  ['Blackfen', -54, 1],
  ['The Red Choir', 55, -30],
  ['Sunken Abbey', -35, 54],
  ['Ashfall', 55, 56],
  ['Frostward', -68, -68],
  ['Crowspire', 75, -81],
  ['Saints’ Rest', -77, 79],
]

// IDs are permanent trophy keys. Keep them stable if the catalog is reordered.
const elites = [
  ['The Pale Keep', 'e-39', 'Ivory Castellan', 'king', 2, 50],
  ['Blackfen', 'e-40', 'Mire Lantern', 'wraith', 3, 65],
  ['The Red Choir', 'e-41', 'Crimson Cantor', 'wraith', 4, 80],
  ['Sunken Abbey', 'e-42', 'Drowned Sexton', 'golem', 4, 80],
  ['Ashfall', 'e-43', 'Kiln Regent', 'king', 5, 100],
  ['Frostward', 'e-44', 'Rime Colossus', 'golem', 5, 100],
  ['Crowspire', 'e-45', 'Rook Sovereign', 'king', 6, 120],
  ['Saints’ Rest', 'e-46', 'Vigil Keeper', 'wraith', 6, 120]
]

export const hunts = elites.map(([region, id, name, kind, level, bonusXp]) => {
  const [, x, z] = landmarks.find(([place]) => place === region)
  return { region, x, z, id, name, kind, level, bonusXp }
})

export const encounterXp = level => 25 * level

// Project one credited kill from the current snapshot. A shared kill can
// change both XP and trophy ownership without advancing this captain's rev.
export function huntReward(hunt, xp) {
  const base = encounterXp(hunt.level)
  const bonus = hunt.earned ? 0 : hunt.bonusXp
  const total = base + bonus
  return { base, bonus, total, level: 1 + Math.floor((xp + total) / 50) }
}

export function ordinaryKind(i) {
  if (i < 3) return ['wraith', 'golem', 'wraith'][i]
  return i % 9 === 0 ? 'king' : i % 2 ? 'wraith' : 'golem'
}

export function encounterName(id) {
  const elite = hunts.find(h => h.id === id)
  if (elite) return elite.name
  const i = Number(id.slice(2))
  if (!Number.isInteger(i) || i < 0 || i >= 39 || id !== 'e-' + i) return id
  const kind = ordinaryKind(i)
  return kind[0].toUpperCase() + kind.slice(1) + ' ' + (i + 1)
}
