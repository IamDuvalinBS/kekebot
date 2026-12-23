// Comandos baneados (.banear) y usuarios funados (.funar), guardados en MongoDB
import mongoose from 'mongoose'
import { getGroup, findParticipant, idsOf, norm } from './utils.js'

const schema = new mongoose.Schema({
  type: String, // 'cmd' | 'user'
  key: String, // nombre del comando o jid principal del usuario
  ids: [String], // todos los ids del usuario (número y @lid)
  by: String
})
schema.index({ type: 1, key: 1 }, { unique: true })
export const Ban = mongoose.models.Ban || mongoose.model('Ban', schema)

// Caché de 30 s para no consultar Mongo en cada mensaje
let cache, at = 0
async function all() {
  if (!cache || Date.now() - at > 30_000) {
    cache = await Ban.find().lean()
    at = Date.now()
  }
  return cache
}
export const refreshBans = () => { cache = null }

// Los números de México llegan como 521… o 52…
const clean = jid => String(norm(jid)).replace(/^521(?=\d{10}@)/, '52')

export const isCmdBanned = async name => (await all()).some(b => b.type === 'cmd' && b.key === name)

export async function findFunado(ids) {
  const wanted = ids.filter(Boolean).map(clean)
  return (await all()).find(b => b.type === 'user' && b.ids.some(i => wanted.includes(clean(i))))
}

// Todos los ids con los que puede aparecer una persona
export async function resolveIds(sock, from, target) {
  if (!from.endsWith('@g.us')) return [target]
  const part = findParticipant(await getGroup(sock, from), target)
  return part ? [...new Set([target, ...idsOf(part)])] : [target]
}
