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
