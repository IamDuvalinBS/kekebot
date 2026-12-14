// Render exige un puerto abierto; también sirve de health check y de auto-ping anti-suspensión.
import http from 'node:http'
import mongoose from 'mongoose'
import { config } from './config.js'
import { logger } from './logger.js'

export const status = { whatsapp: 'iniciando', since: Date.now() }

let server

export function startServer() {
  server = http
    .createServer((req, res) => {
      if (req.url === '/health') {
        const body = JSON.stringify({
          ok: true,
          whatsapp: status.whatsapp,
          db: mongoose.connection.readyState === 1,
          uptime: Math.round(process.uptime()),
          rssMB: Math.round(process.memoryUsage().rss / 1048576)
        })
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(body)
      }
      res.writeHead(200, { 'Content-Type': 'text/plain' })
      res.end('Keke Bot activo')
    })
    .listen(config.port, () => logger.info(`HTTP en puerto ${config.port}`))

  // Render (plan gratis) duerme el servicio tras 15 min sin tráfico: se hace ping a sí mismo cada 10.
  if (config.publicUrl) {
    const timer = setInterval(() => {
      fetch(`${config.publicUrl}/health`, { signal: AbortSignal.timeout(10_000) }).catch(() => {})
    }, 10 * 60_000)
    timer.unref()
    logger.info(`Auto-ping activo (${config.publicUrl})`)
  }
}

export const stopServer = () => new Promise(resolve => (server ? server.close(() => resolve()) : resolve()))
