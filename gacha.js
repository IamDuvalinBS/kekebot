import { Spawn, User } from './database.js'
import { card } from './style.js'

export const SPAWN_SECONDS = 120

export const activeSpawn = chat => Spawn.findOne({ chat, expiresAt: { $gt: new Date() } })

export const setSpawn = (chat, kind, ref) =>
  Spawn.findOneAndUpdate(
    { chat },
    { kind, ref, expiresAt: new Date(Date.now() + SPAWN_SECONDS * 1000) },
    { upsert: true, new: true }
  )

export const pendingCard = (spawn, p) =>
  card({
    title: 'RANDOM KEKE',
    intro: '¡Ya hay alguien esperando!',
    fields: [
      ['Reclama con', `${p}c`, '👀'],
      ['Tiempo', `${Math.max(1, Math.ceil((spawn.expiresAt - Date.now()) / 1000))}s`, '⏳']
    ],
    outro: 'RÁPIDO, QUE SE VA'
  })

// ───── .rw / .rk: cooldown por usuario y ticket 🎟️ directo (para .bomkes) ─────
export const ROLL_COOLDOWN = 20 * 60_000 // 20 min
export const TICKET_CHANCE = 0.01 // 1% por tirada

// Pone el cooldown y tira la suerte del ticket. Devuelve true si salió ticket (ya sumado al usuario).
export async function startRoll(jid, key) {
  const ticket = Math.random() < TICKET_CHANCE
  await User.updateOne(
    { jid },
    { $set: { [`cooldowns.${key}`]: Date.now() + ROLL_COOLDOWN }, ...(ticket ? { $inc: { tickets: 1 } } : {}) }
  )
  return ticket
}

export const ticketLine = p => `Obtuviste un Keke 🎟️. Usa ${p}kekes para ver tus Kekes.`
