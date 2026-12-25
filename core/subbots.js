// ═════════ Motor de subbots (igual que en MamboProyec) ═════════
// .code genera un código de vinculación (sin QR) y ese número queda conectado como subbot, con los mismos
// comandos y datos que el bot principal. Los comandos están en src/subbots/code.js.
//   subbots       -> { _id: numero, creds, dueno, creado, actualizado }
//   subbots_keys  -> { _id: "numero|tipo-id", v }
//   subbots_cfg   -> { _id: 'code', permitidos: [jid] }
// Variables: MAX_SUBBOTS (30) · PAUSA_ENTRE_SUBS_MS (2500) · CODIGO_VINCULACION (KEKEBOTS) · CODIGO_PAIS_DEFECTO (52)
//            ESPERA_SUB_GRUPO_MS (1500) · SUBBOT_RAM_TOPE (0.88) · CODE_SOLO_PERMITIDOS=1
import v8 from 'node:v8'
import mongoose from 'mongoose'
import pino from 'pino'
import {
  makeWASocket, DisconnectReason, BufferJSON, initAuthCreds, proto, makeCacheableSignalKeyStore, jidNormalizedUser
} from './baileys.js'
import { config } from './config.js'
import { logger } from './logger.js'
import { versionWA } from './version.js'
import { handleMessage } from './handler.js'
import { dropGroup, sleep, unwrapMessage } from './utils.js'

const MAX_SUBS = Math.max(1, Number(process.env.MAX_SUBBOTS) || 30)
const PAUSA_ENTRE_SUBS_MS = Number(process.env.PAUSA_ENTRE_SUBS_MS) || 2500
const TIEMPO_VINCULACION_MS = 120_000
const ESPERA_PRINCIPAL_MS = Number(process.env.ESPERA_SUB_GRUPO_MS) || 1500
const RAM_TOPE = Math.min(0.98, Math.max(0.3, Number(process.env.SUBBOT_RAM_TOPE) || 0.88))
// WhatsApp exige exactamente 8 letras/números
const CODIGO = String(process.env.CODIGO_VINCULACION || 'KEKEBOTS').toUpperCase()
const PAIS_DEFECTO = String(process.env.CODIGO_PAIS_DEFECTO || '52').replace(/\D/g, '')
const SOLO_PERMITIDOS = process.env.CODE_SOLO_PERMITIDOS === '1'
const silencio = pino({ level: 'silent' })

// En globalThis para que HOT_RELOAD no pierda los subbots conectados
const G = (globalThis.__kekeSubbots ??= {
  subs: new Map(), fallos: new Map(), reclamados: new Map(), vaciadores: new Map(),
  principal: { sock: null, ids: new Set(), grupos: null }, iniciado: false
})

const col = nombre => mongoose.connection.db.collection(nombre)
const COL_SUBS = () => col('subbots')
const COL_KEYS = () => col('subbots_keys')

// ───────────── Números ─────────────
export const soloDigitos = texto => String(texto || '').split('@')[0].split(':')[0].replace(/\D/g, '').replace(/^00/, '')

export function canonico(texto) {
  let n = soloDigitos(texto)
  if (n.length === 10 && PAIS_DEFECTO) n = PAIS_DEFECTO + n
  if (/^521\d{10}$/.test(n)) n = `52${n.slice(3)}`
  if (/^549\d{10,11}$/.test(n)) n = `54${n.slice(3)}`
  return n
}

function variantes(texto) {
  const c = canonico(texto)
  const lista = new Set([c, soloDigitos(texto)])
  if (/^52\d{10}$/.test(c)) lista.add(`521${c.slice(2)}`)
  if (/^54\d{10}$/.test(c)) lista.add(`549${c.slice(2)}`)
  return [...lista].filter(Boolean)
}

export const mismoNumero = (a, b) => !!canonico(a) && canonico(a) === canonico(b)
export const esNumeroValido = texto => canonico(texto).length >= 8 && canonico(texto).length <= 15
const idDe = jid => String(jid || '').split('@')[0].split(':')[0]

// ───────────── Sesiones en Mongo ─────────────
const serializar = v => JSON.parse(JSON.stringify(v, BufferJSON.replacer))
const restaurar = v => JSON.parse(JSON.stringify(v), BufferJSON.reviver)

async function cargarEstado(numero) {
  const doc = await COL_SUBS().findOne({ _id: numero })
  const creds = doc?.creds ? restaurar(doc.creds) : initAuthCreds()
  const prefijo = `${numero}|`

  // Las claves se guardan en lote (~0.8 s) y EN ORDEN
  const pendientes = new Map()
  let volcando = Promise.resolve()
  let temporizador = null

  const volcar = () => {
    if (!pendientes.size) return volcando
    const lote = [...pendientes]
    pendientes.clear()
    const ops = lote.map(([_id, v]) =>
      v === null ? { deleteOne: { filter: { _id } } } : { updateOne: { filter: { _id }, update: { $set: { v: serializar(v) } }, upsert: true } }
    )
    const mio = volcando.catch(() => {}).then(() => COL_KEYS().bulkWrite(ops, { ordered: false }))
    volcando = mio.catch(() => {})
    return mio.catch(err => {
      for (const [_id, v] of lote) if (!pendientes.has(_id)) pendientes.set(_id, v)
      throw err
    })
  }

  const almacen = {
    get: async (tipo, ids) => {
      const salida = {}
      const faltan = []
      for (const id of ids) {
        const clave = `${prefijo}${tipo}-${id}`
        if (!pendientes.has(clave)) faltan.push(id)
        else if (pendientes.get(clave) !== null) salida[id] = pendientes.get(clave)
      }
      if (!faltan.length) return salida
      const docs = await COL_KEYS().find({ _id: { $in: faltan.map(id => `${prefijo}${tipo}-${id}`) } }).toArray()
      const porId = new Map(docs.map(d => [d._id, d.v]))
      for (const id of faltan) {
        const guardado = porId.get(`${prefijo}${tipo}-${id}`)
        if (guardado === undefined) continue
        let valor = restaurar(guardado)
        if (tipo === 'app-state-sync-key' && valor) valor = proto.Message.AppStateSyncKeyData.fromObject(valor)
        salida[id] = valor
      }
      return salida
    },
    set: async datos => {
      for (const tipo of Object.keys(datos)) for (const id of Object.keys(datos[tipo])) pendientes.set(`${prefijo}${tipo}-${id}`, datos[tipo][id] || null)
      temporizador ??= setTimeout(() => {
        temporizador = null
        volcar().catch(err => logger.warn(`[subbot ${numero}] no se pudieron guardar las claves: ${err.message}`))
      }, 800)
    }
  }

  const keys = makeCacheableSignalKeyStore ? makeCacheableSignalKeyStore(almacen, silencio) : almacen
  const guardarCreds = () =>
    COL_SUBS().updateOne({ _id: numero }, { $set: { creds: serializar(creds), actualizado: Date.now() }, $setOnInsert: { creado: Date.now() } }, { upsert: true })
  const vaciar = async () => {
    if (temporizador) { clearTimeout(temporizador); temporizador = null }
    await volcar().catch(() => {})
    await volcando
  }
  G.vaciadores.set(numero, vaciar)
  return { state: { creds, keys }, guardarCreds, vaciar }
}

// Se llama al apagar el bot: guarda las claves que aún no se escribieron
export const vaciarSesionesSubs = () => Promise.allSettled([...G.vaciadores.values()].map(v => v()))

const vinculado = creds => Boolean(creds?.me && (creds.account || creds.registered || creds.me.name !== '~'))
const PROYECCION = { 'creds.me': 1, 'creds.account': 1, 'creds.registered': 1, dueno: 1 }

async function buscarSub(numero) {
  const doc = await COL_SUBS().findOne({ _id: numero }, { projection: PROYECCION })
  return doc ? { vinculado: vinculado(doc.creds), dueno: doc.dueno || null } : null
}

async function eliminarSub(numero) {
  await COL_KEYS().deleteMany({ _id: { $regex: `^${soloDigitos(numero)}\\|` } })
  await COL_SUBS().deleteOne({ _id: numero })
  G.vaciadores.delete(numero)
}

// ───────────── Permiso para .code ─────────────
export async function permitidosCode() {
  const doc = await col('subbots_cfg').findOne({ _id: 'code' })
  return doc?.permitidos || []
}
export async function permitirCode(id) {
  const r = await col('subbots_cfg').updateOne({ _id: 'code' }, { $addToSet: { permitidos: id } }, { upsert: true })
  return Boolean(r.modifiedCount || r.upsertedCount)
}
export async function quitarPermisoCode(id) {
  const r = await col('subbots_cfg').updateOne({ _id: 'code' }, { $pull: { permitidos: id } })
  return Boolean(r.modifiedCount)
}
export async function puedeUsarCode(ids, owner) {
  if (owner || !SOLO_PERMITIDOS) return true
  const lista = await permitidosCode()
  return ids.some(i => lista.some(x => x === i || (x.endsWith('@s.whatsapp.net') && i.endsWith('@s.whatsapp.net') && mismoNumero(x, i))))
}

// ───────────── Prioridad frente al bot principal ─────────────
function reclamar(id) {
  if (G.reclamados.size >= 800) G.reclamados.delete(G.reclamados.keys().next().value)
  G.reclamados.set(id, Date.now())
}

export function enlazarPrincipal(sock) {
  if (G.principal.sock === sock) return
  G.principal.sock = sock
  G.principal.ids = new Set([sock.user?.id, sock.user?.lid].filter(Boolean).map(idDe))
  sock.ev.on('messages.upsert', ({ messages }) => {
    for (const m of messages) {
      if (!m.key?.id || !m.message) continue
      reclamar(m.key.id)
      if (m.key.remoteJid?.endsWith('@g.us')) G.principal.grupos?.add(m.key.remoteJid)
    }
  })
  sock.ev.on('group-participants.update', ({ id, participants, action }) => {
    if (action !== 'remove') return
    if ((participants || []).some(p => G.principal.ids.has(idDe(typeof p === 'string' ? p : p?.id)))) G.principal.grupos?.delete(id)
  })
  sock.groupFetchAllParticipating?.()
    .then(g => { G.principal.grupos = new Set(Object.keys(g || {})) })
    .catch(() => {})
}

function atender(sock, msg) {
  const chat = msg.key?.remoteJid || ''
  const esGrupo = chat.endsWith('@g.us')
  // Los mensajes del bot principal no se atienden (antilink, hooks, etc. no deben actuar contra él)
  const autor = [msg.key?.participant, msg.key?.participantAlt, esGrupo ? null : chat].filter(Boolean).map(idDe)
  const delPrincipal = !msg.key?.fromMe && autor.some(a => G.principal.ids.has(a))
  if (delPrincipal) return
  const manejar = () => handleMessage(sock, msg).catch(err => logger.error(err, 'Error en handler (subbot)'))

  const esperar = G.principal.sock && msg.key?.id && (esGrupo
    ? (!G.principal.grupos || G.principal.grupos.has(chat))
    : msg.key.fromMe && G.principal.ids.has(idDe(chat))) // el dueño del sub le escribió al principal
  if (!esperar) return void manejar()
  sleep(ESPERA_PRINCIPAL_MS).then(() => { if (!G.reclamados.has(msg.key.id)) return manejar() })
}

// ───────────── Seguir el canal del bot ─────────────
const canalHecho = new Set()
function seguirCanal(sock, numero) {
  const codigo = String(config.links.channel || '').match(/whatsapp\.com\/channel\/([\w-]+)/i)?.[1]
  if (!codigo || canalHecho.has(numero) || typeof sock.newsletterFollow !== 'function') return
  canalHecho.add(numero)
  setTimeout(async () => {
    try {
      const meta = await sock.newsletterMetadata('invite', codigo)
      if (meta?.id) await sock.newsletterFollow(meta.id)
    } catch (err) {
      logger.warn(`[subbot ${numero}] no pudo seguir el canal: ${err.message}`)
    }
  }, 8000 + Math.floor(Math.random() * 4000))
}

// ───────────── Conexión ─────────────
const nuevaEntrada = (numero, extra = {}) => ({
  numero, sock: null, detenido: false, reintentos: 0, enLinea: false, temporizador: null,
  guardando: Promise.resolve(), vinculando: null, codigoPedido: false, conectando: false, ...extra
})

const esperaReintento = e => Math.min(60_000, 5000 * 2 ** Math.min(e.reintentos++, 4)) + Math.floor(Math.random() * 4000)

function liberar(entrada) {
  clearTimeout(entrada.temporizador)
  const sock = entrada.sock
  entrada.sock = null
  if (!sock) return
  try { sock.ev.removeAllListeners(); sock.end(undefined) } catch {}
}

function terminarVinculacion(entrada, ok, error) {
  const v = entrada.vinculando
  if (!v) return
  entrada.vinculando = null
  clearTimeout(v.limite)
  if (ok) G.fallos.delete(entrada.numero)
  else if (entrada.codigoPedido) G.fallos.set(entrada.numero, (G.fallos.get(entrada.numero) || 0) + 1)
  if (error) v.rechazarCodigo(error)
  v.resolverConectado(v.reemplazado ? null : ok)
}

async function conectar(numero) {
  const entrada = G.subs.get(numero)
  if (!entrada || entrada.detenido || entrada.conectando) return
  entrada.conectando = true
  try { await abrir(entrada) } finally { entrada.conectando = false }
}

function programar(numero, espera) {
  const entrada = G.subs.get(numero)
  if (!entrada || entrada.detenido) return
  clearTimeout(entrada.temporizador)
  entrada.temporizador = setTimeout(async () => {
    try {
      await entrada.guardando
      await entrada.vaciar?.()
      await conectar(numero)
    } catch (err) {
      logger.warn(`[subbot ${numero}] no se pudo reconectar: ${err.message}`)
      programar(numero, esperaReintento(entrada))
    }
  }, espera)
}

// Mensajes que no se descifran: borra SOLO las sesiones de cifrado y reconecta
async function reparar(entrada) {
  logger.warn(`Subbot ${entrada.numero}: limpiando sesiones de cifrado (sin desvincular)`)
  liberar(entrada)
  entrada.enLinea = false
  await entrada.guardando
  await entrada.vaciar?.()
  await COL_KEYS().deleteMany({ _id: { $regex: `^${soloDigitos(entrada.numero)}\\|(session|sender-key|sender-key-memory)-` } })
  entrada.reintentos = 0
  programar(entrada.numero, 1500)
}

async function abrir(entrada) {
  const numero = entrada.numero
  liberar(entrada)
  const { state, guardarCreds, vaciar } = await cargarEstado(numero)
  entrada.vaciar = vaciar
  const version = await versionWA()
  if (entrada.detenido) return

  const sock = makeWASocket({
    auth: state,
    version,
    logger: silencio,
    printQRInTerminal: false,
    browser: ['Ubuntu', 'Chrome', '20.0.04'],
    keepAliveIntervalMs: 30_000,
    connectTimeoutMs: 60_000,
    defaultQueryTimeoutMs: 60_000,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    generateHighQualityLinkPreview: false,
    getMessage: async () => undefined,
    fireInitQueries: false,
    shouldIgnoreJid: jid => typeof jid === 'string' && (jid.endsWith('@broadcast') || jid.endsWith('@newsletter'))
  })
  sock.esSubbot = true // core/handler.js: quien escribe desde este número NO es dueño del bot
  entrada.sock = sock

  sock.ev.on('groups.update', c => c.forEach(x => x.id && dropGroup(x.id)))
  sock.ev.on('group-participants.update', ({ id }) => dropGroup(id))
  sock.ev.on('creds.update', () => {
    entrada.guardando = entrada.guardando
      .then(guardarCreds)
      .catch(err => logger.warn(`[subbot ${numero}] no se pudo guardar la sesión: ${err.message}`))
  })

  const fallas = new Map()
  let ultimaReparacion = 0
  sock.ev.on('messages.upsert', ({ messages, type }) => {
    if (type !== 'notify' && type !== 'append') return
    for (const msg of messages) {
      const chat = msg.key?.remoteJid
      if (!chat) continue
      if (!msg.message) {
        if (type !== 'notify' || msg.messageStubType !== 2) continue
        const lista = (fallas.get(chat) || []).filter(t => Date.now() - t < 600_000)
        lista.push(Date.now())
        fallas.set(chat, lista)
        if (lista.length >= 3 && Date.now() - ultimaReparacion > 20 * 60_000) {
          ultimaReparacion = Date.now()
          fallas.clear()
          reparar(entrada).catch(err => logger.warn(`[subbot ${numero}] no se pudo reparar: ${err.message}`))
        }
        continue
      }
      fallas.delete(chat)
      // 'append' = lo que escribe el dueño desde su celular. El atraso viejo se ignora.
      if (type === 'append' && !msg.key.fromMe) continue
      if (Date.now() / 1000 - Number(msg.messageTimestamp || 0) > 60) continue
      msg.message = unwrapMessage(msg.message) || msg.message
      atender(sock, msg)
    }
  })

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (entrada.sock !== sock) return
    if (qr && !state.creds.registered && entrada.vinculando && !entrada.codigoPedido) {
      entrada.codigoPedido = true
      try {
        const fallos = G.fallos.get(numero) || 0
        // México y Argentina a veces aceptan solo la forma 521 / 549: tras 2 fallos se prueba
        const otra = /^52\d{10}$/.test(numero) ? `521${numero.slice(2)}` : /^54\d{10}$/.test(numero) ? `549${numero.slice(2)}` : numero
        const paraCodigo = fallos >= 2 && fallos % 2 === 0 ? otra : numero
        entrada.vinculando.resolverCodigo(await sock.requestPairingCode(paraCodigo, fallos === 0 ? CODIGO : undefined))
      } catch (err) {
        terminarVinculacion(entrada, false, err)
        await quitarSubbot(numero)
      }
      return
    }
    if (connection === 'open') {
      entrada.reintentos = 0
      entrada.enLinea = true
      logger.info(`Subbot ${numero} conectado`)
      terminarVinculacion(entrada, true)
      seguirCanal(sock, numero)
      return
    }
    if (connection !== 'close') return
    entrada.enLinea = false
    if (entrada.detenido) return
    const codigo = lastDisconnect?.error?.output?.statusCode
    const sinTerminar = codigo !== DisconnectReason.restartRequired && entrada.vinculando && !vinculado(state.creds)
    if (codigo === DisconnectReason.loggedOut || sinTerminar) {
      terminarVinculacion(entrada, false)
      await quitarSubbot(numero)
      return
    }
    if (codigo === DisconnectReason.connectionReplaced) {
      logger.warn(`Subbot ${numero}: la sesión se abrió en otro lugar, se detiene`)
      liberar(entrada)
      return
    }
    programar(numero, codigo === DisconnectReason.restartRequired ? 500 : esperaReintento(entrada))
  })
}

// ───────────── API del motor ─────────────
const ramAlta = () => process.memoryUsage().heapUsed / v8.getHeapStatistics().heap_size_limit > RAM_TOPE

export async function iniciarSubbots() {
  if (G.iniciado) return
  G.iniciado = true
  let docs
  try {
    docs = await COL_SUBS().find({}, { projection: PROYECCION }).toArray()
  } catch (err) {
    G.iniciado = false
    return logger.warn(`Subbots: no se pudieron leer las sesiones: ${err.message}`)
  }
  for (const doc of docs) {
    const numero = String(doc._id)
    if (!vinculado(doc.creds)) { await eliminarSub(numero).catch(() => {}); continue }
    if (G.subs.has(numero)) continue
    if (G.subs.size >= MAX_SUBS || ramAlta()) { logger.warn(`Subbots: sin cupo o sin memoria, ${numero} no se inició`); continue }
    G.subs.set(numero, nuevaEntrada(numero))
    try {
      await conectar(numero)
    } catch (err) {
      logger.warn(`[subbot ${numero}] no se pudo iniciar: ${err.message}`)
      programar(numero, esperaReintento(G.subs.get(numero)))
    }
    await sleep(PAUSA_ENTRE_SUBS_MS)
  }
  if (G.subs.size) logger.info(`Subbots activos: ${G.subs.size}`)
}

async function resolverClave(numeroCrudo) {
  const lista = variantes(numeroCrudo)
  for (const v of lista) if (G.subs.has(v)) return v
  for (const v of lista) if (await buscarSub(v)) return v
  return canonico(numeroCrudo)
}

export async function solicitarCodigo(numeroCrudo, dueno) {
  const numero = canonico(numeroCrudo)
  // Un intento anterior sin terminar no debe bloquear pedir otro
  for (const v of variantes(numero)) {
    const e = G.subs.get(v)
    if (e?.vinculando) { e.vinculando.reemplazado = true; await quitarSubbot(v); continue }
    const guardado = await buscarSub(v)
    if (guardado && !guardado.vinculado && !e) await quitarSubbot(v)
    else if (e || guardado) throw new Error('ya_existe')
  }
  if (G.subs.size >= MAX_SUBS) throw new Error('limite')
  if (ramAlta()) throw new Error('ram')

  const entrada = nuevaEntrada(numero)
  const vinculando = {}
  const codigo = new Promise((ok, no) => { vinculando.resolverCodigo = ok; vinculando.rechazarCodigo = no })
  const conectado = new Promise(ok => { vinculando.resolverConectado = ok })
  codigo.catch(() => {})
  const vencer = () => {
    if (entrada.vinculando !== vinculando) return
    // Ya puso el código pero WhatsApp aún termina de vincular: prórroga de 30 s
    if (!vinculando.prorrogado && vinculado(entrada.sock?.authState?.creds)) {
      vinculando.prorrogado = true
      vinculando.limite = setTimeout(vencer, 30_000)
      return
    }
    terminarVinculacion(entrada, false, new Error('vencido'))
    quitarSubbot(numero).catch(() => {})
  }
  vinculando.limite = setTimeout(vencer, TIEMPO_VINCULACION_MS)
  entrada.vinculando = vinculando
  G.subs.set(numero, entrada)

  try {
    await COL_SUBS().updateOne({ _id: numero }, { $set: { dueno }, $setOnInsert: { creado: Date.now() } }, { upsert: true })
    await conectar(numero)
  } catch (err) {
    terminarVinculacion(entrada, false)
    await quitarSubbot(numero)
    throw err
  }
  return { codigo, conectado }
}

/** Detiene y borra un subbot. Con `cerrarSesion` también lo desvincula de WhatsApp. */
export async function quitarSubbot(numeroCrudo, { cerrarSesion = false } = {}) {
  const numero = await resolverClave(numeroCrudo)
  const entrada = G.subs.get(numero)
  const existia = Boolean(entrada || (await buscarSub(numero)))
  if (entrada) {
    entrada.detenido = true
    terminarVinculacion(entrada, false)
    if (cerrarSesion && entrada.sock) await entrada.sock.logout().catch(() => {})
    liberar(entrada)
    await entrada.vaciar?.().catch(() => {})
    G.subs.delete(numero)
  }
  await eliminarSub(numero).catch(err => logger.warn(`[subbot ${numero}] no se pudo borrar: ${err.message}`))
  return existia
}

/** Quién vinculó ese subbot (jid), o null */
export async function duenoDeSub(numero) {
  return (await buscarSub(await resolverClave(numero)))?.dueno || null
}

/** Entrada del subbot VINCULADO cuyo número es exactamente `numero`, o null */
export async function subDeNumero(numero) {
  const clave = await resolverClave(numero)
  if (!(await buscarSub(clave))?.vinculado) return null
  const e = G.subs.get(clave)
  return { numero: clave, enLinea: Boolean(e?.enLinea), sock: e?.sock || null }
}

export const estadoSubbots = () => ({
  limite: MAX_SUBS,
  principal: G.principal.sock?.user?.id ? idDe(jidNormalizedUser(G.principal.sock.user.id)) : null,
  lista: [...G.subs.values()].map(e => ({ numero: e.numero, enLinea: e.enLinea, reintentos: e.reintentos, vinculando: !!e.vinculando }))
})
