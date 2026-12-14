import mongoose from 'mongoose'
import { config } from './core/config.js'
import { logger } from './core/logger.js'
import { connectDB } from './core/database.js'
import { loadPlugins, watchPlugins } from './core/loader.js'
import { startServer, stopServer } from './core/server.js'
import { connect, currentSock } from './core/connection.js'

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
  await stopServer()
  await mongoose.disconnect().catch(() => {})
  process.exit(0)
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

startServer() // primero el puerto: Render lo necesita abierto rápido
await connectDB()
await loadPlugins()
if (config.hotReload) watchPlugins()
await connect()
