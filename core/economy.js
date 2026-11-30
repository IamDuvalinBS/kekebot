// ───────── TIENDA ─────────
// Para agregar objetos nuevos, añade una entrada aquí.
export const SHOP = {
  aura: {
    id: 'aura',
    name: 'Capa de Aura',
    emoji: '🧥',
    price: 2_000_000,
    maxLevel: 10,
    buffPerLevel: 0.02, // +2% de ganancias por nivel (máx +20%)
    upgradeCost: level => 1_000_000 * level, // costo de pasar de nivel L a L+1
    desc: 'Aumenta tus ganancias en work, crime y mine'
  }
}

export const findItem = q => {
  q = (q || '').toLowerCase().trim()
  if (!q) return null
  return SHOP[q] || Object.values(SHOP).find(i => i.name.toLowerCase().includes(q)) || null
}

export const itemLevel = (user, id) => user.items.get(id) || 0

// ───────── BUFOS ─────────
export function getBuff(user) {
  return Object.values(SHOP).reduce((sum, i) => sum + itemLevel(user, i.id) * i.buffPerLevel, 0)
}

export function withBuff(user, amount) {
  const buff = getBuff(user)
  return { total: Math.round(amount * (1 + buff)), buff }
}

// ───────── COOLDOWNS ─────────
export const cooldownLeft = (user, key) => Math.max(0, (user.cooldowns.get(key) || 0) - Date.now())
export const setCooldown = (user, key, ms) => user.cooldowns.set(key, Date.now() + ms)
