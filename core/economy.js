import { parseAmount } from './utils.js'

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
  },
  // Consumible: se compra las veces que quieras y se gasta (no sube de nivel ni da bufo)
  keke: {
    id: 'keke',
    kind: 'consumable',
    field: 'rings', // campo del usuario donde se guarda la cantidad
    name: 'Keke Anillo',
    emoji: '💍',
    price: 100_000,
    aliases: ['anillo', 'ring', 'keke', 'kekeanillo'],
    desc: 'Necesario para pedir matrimonio con .marry'
  }
}

export const findItem = q => {
  q = (q || '').toLowerCase().trim()
  if (!q) return null
  return (
    SHOP[q] ||
    Object.values(SHOP).find(i => i.aliases?.includes(q)) ||
    Object.values(SHOP).find(i => i.name.toLowerCase().includes(q)) ||
    null
  )
}

export const itemLevel = (user, id) => user.items.get(id) || 0

// ───────── BUFOS ─────────
export function getBuff(user) {
  return Object.values(SHOP).reduce((sum, i) => sum + itemLevel(user, i.id) * (i.buffPerLevel || 0), 0)
}

export function withBuff(user, amount) {
  const buff = getBuff(user)
  return { total: Math.round(amount * (1 + buff)), buff }
}

// ───────── COOLDOWNS ─────────
export const cooldownLeft = (user, key) => Math.max(0, (user.cooldowns.get(key) || 0) - Date.now())
export const setCooldown = (user, key, ms) => user.cooldowns.set(key, Date.now() + ms)

// ───────── CASINO (bj, penal, coinflip) ─────────
export const CASINO = {
  MIN_BET: 100,
  MAX_BET: 30_000, // apuesta máxima
  LOSS_KEEP: 0.15 // al perder, te devuelven el 15% de lo apostado (pierdes el 85%)
}
export const lossRefund = bet => Math.floor(bet * CASINO.LOSS_KEEP)

// "all" apuesta todo lo que tengas, con tope en la apuesta máxima
export function parseBet(arg, coins) {
  const s = String(arg ?? '').toLowerCase().trim()
  if (['all', 'todo'].includes(s)) return Math.min(coins, CASINO.MAX_BET)
  return parseAmount(arg, coins)
}
