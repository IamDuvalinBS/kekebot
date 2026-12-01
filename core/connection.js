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

let pairingNumber = config.pairingNumber // se pregunta una sola vez
let fails405 = 0 // 405 seguidos

async function askNumber() {
  if (pairingNumber) return pairingNumber
  if (!process.stdin.isTTY) return ''
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  pairingNumber = (await rl.question('Número del bot con código de país (sin +): ')).replace(/\D/g, '')
  rl.close()
  return pairingNumber
}

export async function connect() {
  const { state, saveCreds } = await useMongoAuthState()

  // Pide el número antes de abrir el socket (si no, WhatsApp cierra la conexión mientras escribes)
  let number = ''
  if (!state.creds.registered) {
    number = await askNumber()
    if (!number) {
      logger.error('Define PAIRING_NUMBER en core/config.js o en las variables de entorno')
      process.exit(1)
    }
  }

  // WA_FETCH_VERSION=false -> usa la versión interna de la librería (útil si WhatsApp responde 405)
  let version
  if (process.env.WA_FETCH_VERSION !== 'false') {
    try {
      ;({ version } = await fetchLatestBaileysVersion())
      logger.info(`Versión de WhatsApp Web: ${version.join('.')}`)
    } catch (err) {
      logger.warn(`No pude obtener la última versión (${err.message}), uso la de la librería`)
    }
  } else {
    logger.info('Usando la versión interna de la librería')
  }

  const silent = pino({ level: 'silent' })
  const sock = makeWASocket({
    ...(version ? { version } : {}),
    logger: silent,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore ? makeCacheableSignalKeyStore(state.keys, silent) : state.keys
    },
    browser: Browsers?.ubuntu ? Browsers.ubuntu('Chrome') : ['Ubuntu', 'Chrome', '20.0.04'],
    printQRInTerminal: false,
    markOnlineOnConnect: false
  })

  // ───── Vinculación por código (sin QR) ─────
  // Se pide el número UNA vez. El código se solicita con el evento qr o, si no llega, a los 3 s.
  let closed = false
  if (!sock.authState.creds.registered) {
    let codeRequested = false
    const requestCode = async () => {
      if (codeRequested || closed) return
      codeRequested = true
      try {
        const code = await sock.requestPairingCode(number)
        logger.info(`CÓDIGO DE VINCULACIÓN: ${code}`)
      } catch (err) {
        logger.warn(`No pude pedir el código: ${err.message}`)
      }
    }
    sock.ev.on('connection.update', ({ qr }) => { if (qr) requestCode() })
    setTimeout(requestCode, 3000)
  }

  // Guarda creds en orden (y permite esperar a que terminen antes de reconectar)
  let pendingSave = Promise.resolve()
  sock.ev.on('creds.update', () => {
    pendingSave = pendingSave.then(() => saveCreds()).catch(err => logger.warn(`No pude guardar creds: ${err.message}`))
  })

  sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
    if (connection === 'open') {
      fails405 = 0
      logger.info('Conectado a WhatsApp')
    }
    if (connection === 'close') {
      if (closed) return // evita reconectar dos veces
      closed = true

      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        logger.error('Sesión cerrada. Borra la colección wa_auth en Mongo y vuelve a vincular.')
        process.exit(1)
      }

      logger.warn(`Conexión cerrada (${code}). Reconectando...`)
      if (code === 405) {
        fails405++
        if (fails405 >= 4) {
          logger.error('WhatsApp rechaza la conexión (405) una y otra vez. Me detengo para no empeorarlo.')
          logger.error('Prueba: 1) WA_FETCH_VERSION=false npm start  2) npm install  3) otra red o espera 30 min')
          process.exit(1)
        }
      }

      await pendingSave
      try { sock.ev.removeAllListeners() } catch {}
      try { sock.end?.(undefined) } catch {}

      // 405 = rechazo: espera más para no empeorarlo
      const wait = code === 405 ? 10000 : 3000
      setTimeout(() => connect().catch(err => logger.error(err, 'Error al reconectar')), wait)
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
