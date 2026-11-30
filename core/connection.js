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
import { dropGroup, norm } from './utils.js'
import { getChat } from './database.js'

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

  let pendingSave = Promise.resolve()
  sock.ev.on('creds.update', () => {
    pendingSave = pendingSave.then(() => saveCreds()).catch(err => logger.warn(`No pude guardar creds: ${err.message}`))
  })

  let closed = false
  sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
    if (connection === 'open') logger.info('Conectado a WhatsApp')
    if (connection === 'close') {
      if (closed) return // evita reconectar dos veces
      closed = true

      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        logger.error('Sesión cerrada. Borra la colección wa_auth en Mongo y vuelve a vincular.')
        process.exit(1)
      }

      logger.warn(`Conexión cerrada (${code}). Reconectando...`)

      // Espera a que las credenciales nuevas queden guardadas en Mongo
      await pendingSave
      // Apaga el socket viejo para que no pise las creds del nuevo
      try { sock.ev.removeAllListeners() } catch {}
      try { sock.end?.(undefined) } catch {}

      setTimeout(() => connect().catch(err => logger.error(err, 'Error al reconectar')), 3000)
    }
  })

  // Si alguien baneado (.ban) vuelve a entrar al grupo, se le saca otra vez
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    if (action !== 'add') return
    try {
      const chat = await getChat(id)
      if (!chat.banned?.length) return
      for (const p of participants) {
        const ids = (typeof p === 'string' ? [p] : [p.id, p.lid, p.phoneNumber]).filter(Boolean)
        if (!ids.some(i => chat.banned.includes(norm(i)))) continue
        const raw = typeof p === 'string' ? p : p.id
        await sock.groupParticipantsUpdate(id, [raw], 'remove')
        dropGroup(id)
        await sock.sendMessage(id, { text: `🚫 @${raw.split('@')[0]} está baneado de este grupo.`, mentions: [raw] })
      }
    } catch (err) {
      logger.warn(`No pude sacar a un baneado: ${err.message}`)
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
