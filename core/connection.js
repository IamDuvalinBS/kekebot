import pino from 'pino'
import readline from 'node:readline/promises'
import {
  makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers
} from './baileys.js'
import { config } from './config.js'
import { logger } from './logger.js'
import { useMongoAuthState } from './mongoAuth.js'
import { handleMessage } from './handler.js'

export async function connect() {
  const { state, saveCreds } = await useMongoAuthState()
  const { version } = await fetchLatestBaileysVersion()

  const silent = pino({ level: 'silent' })
  const sock = makeWASocket({
    version,
    logger: silent,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore ? makeCacheableSignalKeyStore(state.keys, silent) : state.keys
    },
    browser: Browsers?.ubuntu ? Browsers.ubuntu('Chrome') : ['Ubuntu', 'Chrome', '20.0.04'],
    printQRInTerminal: false,
    markOnlineOnConnect: false
  })

  // Vinculación por código (sin QR)
  if (!sock.authState.creds.registered) {
    let number = config.pairingNumber
    if (!number && process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
      number = (await rl.question('Número del bot con código de país (sin +): ')).replace(/\D/g, '')
      rl.close()
    }
    if (!number) {
      logger.error('Define PAIRING_NUMBER en core/config.js o en las variables de entorno')
      process.exit(1)
    }
    setTimeout(async () => {
      const code = await sock.requestPairingCode(number)
      logger.info(`CÓDIGO DE VINCULACIÓN: ${code}`)
    }, 3000)
  }

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
    if (connection === 'open') logger.info('Conectado a WhatsApp')
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        logger.error('Sesión cerrada. Borra la colección wa_auth en Mongo y vuelve a vincular.')
        process.exit(1)
      }
      logger.warn(`Conexión cerrada (${code}). Reconectando...`)
      connect()
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const msg of messages) {
      try {
        await handleMessage(sock, msg)
      } catch (err) {
        logger.error(err, 'Error en handler')
      }
    }
  })

  return sock
}
