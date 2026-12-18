import os from 'node:os'
import crypto from 'node:crypto'
import mongoose from 'mongoose'
import pino from 'pino'
import readline from 'node:readline/promises'
import {
  makeWASocket,
  DisconnectReason,
  makeCacheableSignalKeyStore,
  Browsers
} from './baileys.js'
import { config } from './config.js'
import { logger } from './logger.js'
import { useMongoAuthState } from './mongoAuth.js'
import { handleMessage } from './handler.js'
import { dropGroup, norm } from './utils.js'
import { getChat } from './database.js'
import { status } from './server.js'
import { registry } from './loader.js'

export let currentSock = null
const msgRetryCounterCache = new Map() // reintentos de descifrado (evita bucles de mensajes)

let pairingNumber = config.pairingNumber // se pregunta una sola vez
let fails405 = 0 // 405 seguidos
export const SESSION_REPLACED_EXIT = 3 // start-termux.sh no reinicia con este código

// ───── Dueño de la sesión (evita el bucle cuando hay varias instancias) ─────
// Al arrancar, esta instancia se anota en Mongo como la dueña. Si WhatsApp la expulsa (440), mira quién
// es el dueño: si sigue siendo ella (nadie más nuevo arrancó) reconecta; si hay otra más nueva, se aparta.
// Así SIEMPRE gana la última instancia en encenderse y las viejas se apagan solas.
const INSTANCE_ID = crypto.randomUUID()
let claimed = false

const ownerDoc = () => mongoose.connection.db.collection('wa_instance')

async function claimSession() {
  if (claimed) return
  try {
    await ownerDoc().updateOne(
      { _id: 'owner' },
      { $set: { id: INSTANCE_ID, host: os.hostname(), pid: process.pid, at: Date.now() } },
      { upsert: true }
    )
    claimed = true
    logger.info('Esta instancia tomó la sesión (si había otras, se apagarán solas)')
  } catch (err) {
    logger.warn(`No pude registrar la instancia en Mongo: ${err.message}`)
  }
}

async function iAmOwner() {
  try {
    const doc = await ownerDoc().findOne({ _id: 'owner' })
    return !doc || doc.id === INSTANCE_ID
  } catch {
    return true // si no puedo consultar, sigo prendido
  }
}

async function askNumber() {
  if (pairingNumber) return pairingNumber
  if (!process.stdin.isTTY) return ''
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  pairingNumber = (await rl.question('Número del bot con código de país (sin +): ')).replace(/\D/g, '')
  rl.close()
  return pairingNumber
}

// Borra la sesión guardada (solo wa_auth: los datos del bot no se tocan)
const wipeSession = () => mongoose.connection.db.collection('wa_auth').deleteMany({})
let lastWipe = 0

// Versión actual de WhatsApp Web (si es vieja, WhatsApp cierra con 405). Igual que en MamboProyec.
const RESPALDO = [2, 3000, 1056665813] // solo si no se puede leer la actual

async function versionWA() {
  // WA_VERSION=2.3000.xxxxxxxxxx permite forzarla desde Render sin tocar código
  const fija = process.env.WA_VERSION?.split('.').map(Number)
  if (fija?.length === 3 && fija.every(Number.isFinite)) return fija
  try {
    const res = await fetch('https://web.whatsapp.com/sw.js', {
      headers: {
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
        'sec-fetch-site': 'none',
        accept: '*/*'
      },
      signal: AbortSignal.timeout(10_000)
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const rev = (await res.text()).match(/\\?"client_revision\\?":\s*(\d+)/)?.[1]
    if (!rev) throw new Error('sw.js sin client_revision')
    logger.info(`Versión de WhatsApp Web: 2.3000.${rev}`)
    return [2, 3000, Number(rev)]
  } catch (err) {
    logger.warn(`No pude leer la versión de WhatsApp (${err.message}), uso ${RESPALDO.join('.')}`)
    return RESPALDO
  }
}

export async function connect() {
  await claimSession()
  let { state, saveCreds } = await useMongoAuthState()

  // Vinculación a medias (se pidió código y no se completó): no sirve, se empieza de cero
  if (!state.creds.registered && !state.creds.account && state.creds.me) {
    logger.warn('La sesión guardada quedó a medias: se borra y se pedirá un código nuevo')
    await wipeSession()
    ;({ state, saveCreds } = await useMongoAuthState())
  }

  // Pide el número antes de abrir el socket (si no, WhatsApp cierra la conexión mientras escribes)
  let number = ''
  if (!state.creds.registered) {
    number = await askNumber()
    if (!number) {
      logger.error('Define PAIRING_NUMBER en core/config.js o en las variables de entorno')
      process.exit(1)
    }
  }

  const version = await versionWA()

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
    markOnlineOnConnect: false,
    // Ahorro de RAM/datos (Termux y Render gratis): no descargar historial ni previews pesadas
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    generateHighQualityLinkPreview: false,
    fireInitQueries: true,
    connectTimeoutMs: 60_000,
    keepAliveIntervalMs: 25_000,
    defaultQueryTimeoutMs: 60_000,
    retryRequestDelayMs: 500,
    maxMsgRetryCount: 3,
    msgRetryCounterCache: { get: k => msgRetryCounterCache.get(k), set: (k, v) => msgRetryCounterCache.set(k, v), del: k => msgRetryCounterCache.delete(k), flushAll: () => msgRetryCounterCache.clear() },
    getMessage: async () => undefined
  })
  currentSock = sock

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
    if (connection === 'connecting') status.whatsapp = 'conectando'
    if (connection === 'open') {
      fails405 = 0
      status.whatsapp = 'conectado'
      logger.info('Conectado a WhatsApp')
    }
    if (connection === 'close') {
      if (closed) return // evita reconectar dos veces
      closed = true

      status.whatsapp = 'reconectando'
      const code = lastDisconnect?.error?.output?.statusCode
      // 440: la sesión se abrió en otro lado. Si esta instancia es la dueña (la más nueva) se queda prendida
      // y reconecta; si hay una más nueva, se aparta para no pelear con ella.
      let replaced = false
      if (code === DisconnectReason.connectionReplaced) {
        if (!(await iAmOwner())) {
          logger.error('Hay una instancia más nueva con la sesión (440). Esta se apaga y le deja el paso.')
          process.exit(SESSION_REPLACED_EXIT)
        }
        replaced = true
        logger.warn('La sesión se abrió en otro lado (440), pero esta es la instancia dueña: sigo prendida y reconecto...')
      }
      // 401: WhatsApp cerró la sesión o ya no sirve
      const loggedOut = code === DisconnectReason.loggedOut
      if (loggedOut && !(await iAmOwner())) {
        logger.error('Hay una instancia más nueva: esta se apaga sin tocar la sesión')
        process.exit(SESSION_REPLACED_EXIT)
      }

      logger.warn(`Conexión cerrada (${code}). Reconectando...`)
      if (code === 405) {
        fails405++
        if (fails405 >= 4) {
          logger.error('WhatsApp rechaza la conexión (405) una y otra vez. Me detengo para no empeorarlo.')
          logger.error('Prueba: pon WA_VERSION en Render o espera 30 min')
          process.exit(1)
        }
      }

      await pendingSave
      try { sock.ev.removeAllListeners() } catch {}
      try { sock.end?.(undefined) } catch {}

      // 405 = rechazo: espera más para no empeorarlo
      let wait = code === 405 ? 10000 : replaced ? 5000 : 3000

      if (loggedOut) {
        logger.error('Sesión cerrada o inválida: la borro y te mando un código de vinculación nuevo')
        try {
          await wipeSession()
          // Si se acaba de borrar y vuelve a fallar, espera 1 min para no pedir códigos sin parar
          if (Date.now() - lastWipe < 60_000) wait = 60_000
          lastWipe = Date.now()
        } catch (err) {
          logger.error(`No pude borrar la sesión: ${err.message}`)
          process.exit(1)
        }
      }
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

  // Entradas y salidas del grupo (bienvenida, despedida...): cada plugin con groupUpdate() se entera
  sock.ev.on('group-participants.update', async update => {
    for (const p of registry.groupUpdates) {
      try { await p.groupUpdate(sock, update) } catch (err) { logger.warn(`groupUpdate: ${err.message}`) }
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
