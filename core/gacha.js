import { Spawn } from './database.js'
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
