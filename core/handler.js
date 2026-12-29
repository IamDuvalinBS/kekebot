import { jidNormalizedUser } from './baileys.js'
import { config } from './config.js'
import { registry } from './loader.js'
import { getUser, getChat } from './database.js'
import { denied } from './style.js'
import { estadoPremium, avisoPremium } from './web.js'
import { xpPorComando } from './xp.js'
import { isCmdBanned, findFunado } from './bans.js'
import { unwrapMessage, getGroup, isSame, isDueno as esDueno, isOwner as esOwner, idsOf } from './utils.js'

// Un comando a la vez por usuario en economía/gacha/perfil: evita cobrar doble (.daily, .bj, etc.)
const queues = new Map()
function inQueue(key, task) {
  const next = (queues.get(key) || Promise.resolve()).catch(() => {}).then(task)
  queues.set(key, next)
  return next.finally(() => { if (queues.get(key) === next) queues.delete(key) })
}

function getText(msg) {
  const m = msg.message
  return (
    m?.conversation ||
    m?.extendedTextMessage?.text ||
    m?.imageMessage?.caption ||
    m?.videoMessage?.caption ||
    ''
  )
}

// Varios bots (principal + subbots) en el mismo grupo reciben cada mensaje: solo uno lo atiende
const vistos = new Set()
function yaAtendido(key) {
  if (vistos.has(key)) return true
  vistos.add(key)
  if (vistos.size > 2000) vistos.delete(vistos.values().next().value)
  return false
}

export async function handleMessage(sock, msg) {
  if (!msg.message) return
  msg.message = unwrapMessage(msg.message) || msg.message

  // Mensajes escritos desde la cuenta del propio bot (el dueño del número principal)
  const fromMe = !!msg.key.fromMe
  // Ignora mensajes viejos (historial) para no ejecutar comandos antiguos
  if (fromMe && Date.now() / 1000 - Number(msg.messageTimestamp || 0) > 60) return

  const from = msg.key.remoteJid
  if (!from || from === 'status@broadcast') return

  const isGroup = from.endsWith('@g.us')
  if (isGroup && msg.key.id && yaAtendido(`${from}|${msg.key.id}`)) return
  const sender = fromMe
    ? jidNormalizedUser(sock.user?.id || from)
    : jidNormalizedUser(msg.key.participant || from)
  const number = sender.split('@')[0]
  const body = getText(msg).trim()
  // El número del bot principal (fromMe) siempre cuenta como dueño
  let ids = [sender, msg.key.participantAlt, msg.key.senderPn].filter(Boolean)
  // En grupos el remitente puede llegar como @lid: se busca su número real en los participantes
  if (!fromMe && isGroup && sender.endsWith('@lid') && !ids.some(esOwner)) {
    try {
      const part = (await getGroup(sock, from)).participants.find(p => isSame(p, sender))
      if (part) ids = [...ids, ...idsOf(part)]
    } catch {}
  }
  // En un subbot, lo que escribe su propio número NO lo convierte en dueño del bot
  const isDueno = (fromMe && !sock.esSubbot) || ids.some(esDueno)
  const isOwner = isDueno || ids.some(esOwner)

  // Número de teléfono real de quien escribe (null si WhatsApp solo manda el @lid)
  const alt = !fromMe && !isGroup ? msg.key.remoteJidAlt : null
  if (alt) ids.push(alt)
  const conNumero = ids.find(i => i.endsWith('@s.whatsapp.net'))
  const phone = conNumero ? conNumero.split('@')[0].split(':')[0] : null

  // ───── Comando (si lo hay) ─────
  const prefix = config.prefixes.find(p => body.startsWith(p))
  const [rawName, ...args] = prefix ? body.slice(prefix.length).trim().split(/\s+/) : []
  const name = rawName?.toLowerCase()
  const cmd = name ? registry.commands.get(name) : undefined

  // Desde el número del bot: la IA solo atiende si escribes "keke" en un grupo.
  // Lo que envía el propio bot llega como 'append' y no pasa por aquí.
  const llamaIA = fromMe && !cmd && !prefix && isGroup && !sock.esSubbot && /\bkeke(?:\s*bot)?\b/i.test(body)
  if (fromMe && !cmd && !llamaIA) return

  // ───── Bot apagado en este grupo (.keke off): solo responde a .keke ─────
  const chat = isGroup ? await getChat(from) : null
  if (chat?.botOff && cmd?.name !== 'keke') return

  const reply = (content, extra = {}) =>
    sock.sendMessage(
      from,
      typeof content === 'string' ? { text: content, ...extra } : { ...content, ...extra },
      { quoted: msg }
    )

  const ctx = {
    sock, msg, from, sender, number, body, isGroup, isOwner, isDueno, reply, config, chat,
    ids, phone, cmd, command: name, usedPrefix: prefix, args, text: args.join(' ')
  }

  // Funado (.funar): no puede usar nada. La moderación de grupos (mute, antilink) sí le aplica.
  const funado = !isOwner && Boolean(await findFunado([...ids, msg.key.remoteJidAlt]))

  // Hooks sin comando (afk, mute, AceptarKeke...). Si devuelven true, se corta.
  for (const p of registry.befores) {
    if (llamaIA && p.category !== 'ia') continue
    if (funado && p.category !== 'grupos') continue
    // En los subbots la IA no contesta sola: respondería a los contactos de quien lo vinculó
    if (sock.esSubbot && p.category === 'ia') continue
    if (await p.before(ctx)) return
  }

  if (!cmd) return
  if (funado) return reply(denied('Estás funado, no puedes usar el bot'))
  if (await isCmdBanned(cmd.name)) return reply(denied('Ese comando anda baneado por un owner'))

  // ───── Flags del plugin ─────
  if (cmd.dueno && !isDueno) return reply(denied('Solo mis dueños pueden usar este comando'))
  if (cmd.owner && !isOwner) return reply(denied('Solo mi owner puede usar este comando'))
  if (cmd.group && !isGroup) return reply(denied('Este comando solo funciona en grupos'))
  if (cmd.private && isGroup) return reply(denied('Este comando solo funciona en privado'))

  if (cmd.premium && !isOwner) {
    const estado = await estadoPremium(phone)
    if (!estado.premium) return reply(denied(avisoPremium(estado, prefix)))
  }

  if (cmd.admin || cmd.botAdmin) {
    if (!isGroup) return reply(denied('Este comando solo funciona en grupos'))
    const meta = await getGroup(sock, from)
    const botJids = [sock.user?.id, sock.user?.lid].filter(Boolean).map(jidNormalizedUser)
    const isAdmin = meta.participants.some(p => isSame(p, sender) && p.admin)
    const isBotAdmin = meta.participants.some(p => botJids.some(b => isSame(p, b)) && p.admin)
    if (cmd.admin && !isAdmin && !isOwner) return reply(denied('Solo los admins pueden usar esto'))
    if (cmd.botAdmin && !isBotAdmin) return reply(denied('Necesito ser admin para hacer esto'))
    ctx.isAdmin = isAdmin
    ctx.isBotAdmin = isBotAdmin
  }

  const run = async () => {
    ctx.user = await getUser(sender, msg.pushName)
    await cmd.run(ctx)
  }

  if (['economia', 'gacha', 'perfil'].includes(cmd.category)) await inQueue(sender, run)
  else await run()

  await xpPorComando(ctx)
}
