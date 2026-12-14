// Guarda la sesión de WhatsApp en MongoDB (no se pierde al reiniciar Render).
import mongoose from 'mongoose'
import { initAuthCreds, BufferJSON, proto } from './baileys.js'

export async function useMongoAuthState() {
  const col = mongoose.connection.db.collection('wa_auth')

  // Mongo solo acepta objetos como documento. Baileys también guarda strings/números/arrays
  // (p. ej. los mapeos LID<->número), así que esos se envuelven en { __v: valor }.
  const toDoc = data => {
    const v = JSON.parse(JSON.stringify(data, BufferJSON.replacer))
    const isObj = v !== null && typeof v === 'object' && !Array.isArray(v)
    return isObj ? v : { __v: v }
  }
  const write = (data, id) => col.replaceOne({ _id: id }, toDoc(data), { upsert: true })

  // Caché en RAM de las llaves de Signal: evita ir a Mongo en cada mensaje cifrado (mucho más rápido
  // y gasta menos datos en Termux/Render). Escritura inmediata a Mongo (write-through).
  const cache = new Map()
  const cacheSet = (id, value) => {
    cache.set(id, value)
    if (cache.size > 5000) cache.delete(cache.keys().next().value)
  }

  const read = async id => {
    const doc = await col.findOne({ _id: id })
    if (!doc) return null
    const { _id, ...rest } = doc
    const payload = Object.keys(rest).length === 1 && '__v' in rest ? rest.__v : rest
    return JSON.parse(JSON.stringify(payload), BufferJSON.reviver)
  }

  const remove = id => col.deleteOne({ _id: id })

  const creds = (await read('creds')) || initAuthCreds()

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {}
          await Promise.all(
            ids.map(async id => {
              const key = `${type}-${id}`
              let value = cache.has(key) ? cache.get(key) : await read(key)
              if (value != null && !cache.has(key)) cacheSet(key, value)
              if (type === 'app-state-sync-key' && value && !(value instanceof proto.Message.AppStateSyncKeyData)) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value)
              }
              data[id] = value
            })
          )
          return data
        },
        set: async data => {
          // Una sola operación bulk en vez de una por llave
          const ops = []
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id]
              const key = `${category}-${id}`
              if (value) {
                cacheSet(key, value)
                ops.push({ replaceOne: { filter: { _id: key }, replacement: toDoc(value), upsert: true } })
              } else {
                cache.delete(key)
                ops.push({ deleteOne: { filter: { _id: key } } })
              }
            }
          }
          if (ops.length) await col.bulkWrite(ops, { ordered: false })
        }
      }
    },
    saveCreds: () => write(creds, 'creds')
  }
}
