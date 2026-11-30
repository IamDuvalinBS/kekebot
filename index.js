import { config } from './core/config.js'
import { logger } from './core/logger.js'
import { connectDB } from './core/database.js'
import { loadPlugins, watchPlugins } from './core/loader.js'
import { startServer } from './core/server.js'
import { connect } from './core/connection.js'

process.on('unhandledRejection', err => logger.error(err, 'unhandledRejection'))
process.on('uncaughtException', err => logger.error(err, 'uncaughtException'))

if (!config.mongoUri) {
  logger.error('Falta MONGO_URI en las variables de entorno')
  process.exit(1)
}

startServer()
await connectDB()
await loadPlugins()
if (config.hotReload) watchPlugins()
await connect()
