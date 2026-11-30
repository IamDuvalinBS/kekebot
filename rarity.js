// Rarezas del gacha. Para cambiar probabilidades edita "weight".
export const RARITIES = [
  { id: 'comun', name: 'Común', emoji: '⚪', weight: 55 },
  { id: 'rara', name: 'Rara', emoji: '🔵', weight: 25 },
  { id: 'epica', name: 'Épica', emoji: '🟣', weight: 12 },
  { id: 'legendaria', name: 'Legendaria', emoji: '🟡', weight: 6 },
  { id: 'dios', name: 'Dios', emoji: '🔱', weight: 2 }
]

export const findRarity = id => RARITIES.find(r => r.id === id) || RARITIES[0]
export const rarityRank = id => Math.max(0, RARITIES.findIndex(r => r.id === id))
