import pino from 'pino'
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} from '@whiskeysockets/baileys'
import { config } from './config.js'
import { logger } from './logger.js'
import { useMongoAuthState } from './mongoAuth.js'
import { handleMessage } from './handler.js'

export async function connect() {
  const { state, saveCreds } = await useMongoAuthState()
  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    auth: state,
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false
  })

  // Vinculación por código (sin QR)
  if (!sock.authState.creds.registered) {
    if (!config.pairingNumber) {
      logger.error('Define PAIRING_NUMBER para vincular el bot')
      process.exit(1)
    }
    setTimeout(async () => {
      const code = await sock.requestPairingCode(config.pairingNumber)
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
