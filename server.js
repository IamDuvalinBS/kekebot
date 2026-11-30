// Render exige un puerto abierto; también sirve de health check.
import http from 'node:http'
import { config } from './config.js'
import { logger } from './logger.js'

export function startServer() {
  http
    .createServer((_, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' })
      res.end('Keke Bot activo')
    })
    .listen(config.port, () => logger.info(`HTTP en puerto ${config.port}`))
}
