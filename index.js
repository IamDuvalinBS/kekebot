 import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { config } from './core/config.js'
import { logger } from './core/logger.js'
import { connectDB } from './core/database.js'
import { loadPlugins, watchPlugins } from './core/loader.js'
import { startServer, stopServer } from './core/server.js'
import { connect, currentSock } from './core/connection.js'
import { vaciarSesionesSubs } from './core/subbots.js'

process.on('unhandledRejection', err => logger.error(err, 'unhandledRejection'))
process.on('uncaughtException', err => logger.error(err, 'uncaughtException'))

if (!config.mongoUri) {
  logger.error('Falta MONGO_URI (ponla en .env, en las variables de Render o en core/config.js)')
  process.exit(1)
}

// Render manda SIGTERM al hacer deploy/reiniciar; Termux al cerrar con Ctrl+C. Cierra todo limpio
// para no dejar la sesión de WhatsApp a medias.
let closing = false
async function shutdown(signal) {
  if (closing) return
  closing = true
  logger.info(`${signal}: cerrando...`)
  setTimeout(() => process.exit(0), 8000).unref() // tope por si algo se cuelga
  try { currentSock?.end?.(undefined) } catch {}
  await vaciarSesionesSubs()
  await stopServer()
  await mongoose.disconnect().catch(() => {})
  process.exit(0)
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

startServer() // primero el puerto: Render lo necesita abierto rápido
try {
  await connectDB()
} catch (err) {
  // Sin base de datos el bot no puede funcionar: avisa claro y sale (Render lo reinicia solo)
  if (/auth/i.test(err.message)) logger.error('MongoDB rechazó el usuario o la contraseña. Revisa MONGO_USER y MONGO_PASS en core/config.js (Atlas > Database Access)')
  else logger.error(err, 'No pude conectar a MongoDB (revisa Atlas > Network Access)')
  process.exit(1)
}

// Sesión de WhatsApp: la carpeta `auth_info` es solo un marcador local.
// Si la borras (rm -rf auth_info), al prender el bot se borra la sesión guardada en Mongo
// y te pide vincular de nuevo. Si existe, se conserva la misma sesión.
// (En Render no se usa: su disco se borra en cada deploy y perderías la sesión.)
if (!config.isRender) {
  const marker = fileURLToPath(new URL('./auth_info', import.meta.url))
  if (!fs.existsSync(marker)) {
    await mongoose.connection.db.collection('wa_auth').deleteMany({})
    fs.mkdirSync(marker, { recursive: true })
    logger.info('auth_info no existía: sesión anterior borrada, se creará una nueva')
  }
}
await loadPlugins()
if (config.hotReload) watchPlugins()
await connect()
