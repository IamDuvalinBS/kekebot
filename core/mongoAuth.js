// Guarda la sesión de WhatsApp en MongoDB (no se pierde al reiniciar Render).
import mongoose from 'mongoose'
import { initAuthCreds, BufferJSON, proto } from './baileys.js'

export async function useMongoAuthState() {
  const col = mongoose.connection.db.collection('wa_auth')

  // Mongo solo acepta objetos como documento. Baileys también guarda strings/números/arrays
  // (p. ej. los mapeos LID<->número), así que esos se envuelven en { __v: valor }.
  const write = (data, id) => {
    const v = JSON.parse(JSON.stringify(data, BufferJSON.replacer))
    const isObj = v !== null && typeof v === 'object' && !Array.isArray(v)
    return col.replaceOne({ _id: id }, isObj ? v : { __v: v }, { upsert: true })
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
              let value = await read(`${type}-${id}`)
              if (type === 'app-state-sync-key' && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value)
              }
              data[id] = value
            })
          )
          return data
        },
        set: async data => {
          const tasks = []
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id]
              const key = `${category}-${id}`
              tasks.push(value ? write(value, key) : remove(key))
            }
          }
          await Promise.all(tasks)
        }
      }
    },
    saveCreds: () => write(creds, 'creds')
  }
}
