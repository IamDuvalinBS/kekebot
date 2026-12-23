import { jidNormalizedUser } from './baileys.js'
import { config } from './config.js'
import { registry } from './loader.js'
import { getUser, getChat } from './database.js'
import { denied } from './style.js'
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
  const isDueno = fromMe || ids.some(esDueno)
  const isOwner = isDueno || ids.some(esOwner)

  // ───── Comando (si lo hay) ─────
  const prefix = config.prefixes.find(p => body.startsWith(p))
  const [rawName, ...args] = prefix ? body.slice(prefix.length).trim().split(/\s+/) : []
  const name = rawName?.toLowerCase()
  const cmd = name ? registry.commands.get(name) : undefined

  if (fromMe && !cmd) return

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
    cmd, command: name, usedPrefix: prefix, args, text: args.join(' ')
  }

  // Funado (.funar): no puede usar nada. La moderación de grupos (mute, antilink) sí le aplica.
  const funado = !isOwner && Boolean(await findFunado([...ids, msg.key.remoteJidAlt]))

  // Hooks sin comando (afk, mute, AceptarKeke...). Si devuelven true, se corta.
  for (const p of registry.befores) {
    if (funado && p.category !== 'grupos') continue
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
}
