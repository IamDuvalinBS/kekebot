import { jidNormalizedUser } from '@whiskeysockets/baileys'
import { config } from './config.js'
import { registry } from './loader.js'
import { getUser } from './database.js'
import { denied } from './style.js'

const groupCache = new Map()

async function getGroup(sock, jid) {
  const hit = groupCache.get(jid)
  if (hit && Date.now() - hit.at < 60_000) return hit.meta
  const meta = await sock.groupMetadata(jid)
  groupCache.set(jid, { meta, at: Date.now() })
  return meta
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

const isSame = (p, jid) =>
  jidNormalizedUser(p.id) === jid || (p.phoneNumber && jidNormalizedUser(p.phoneNumber) === jid)

export async function handleMessage(sock, msg) {
  if (!msg.message || msg.key.fromMe) return
  const from = msg.key.remoteJid
  if (!from || from === 'status@broadcast') return

  const isGroup = from.endsWith('@g.us')
  const sender = jidNormalizedUser(msg.key.participant || from)
  const number = sender.split('@')[0]
  const body = getText(msg).trim()
  const isOwner = config.owners.includes(number)

  const reply = (content, extra = {}) =>
    sock.sendMessage(
      from,
      typeof content === 'string' ? { text: content, ...extra } : { ...content, ...extra },
      { quoted: msg }
    )

  const ctx = { sock, msg, from, sender, number, body, isGroup, isOwner, reply, config }

  // Hooks sin comando (antilink, autorespuestas...). Si devuelven true, se corta.
  for (const p of registry.befores) {
    if (await p.before(ctx)) return
  }

  const prefix = config.prefixes.find(p => body.startsWith(p))
  if (!prefix) return
  const [name, ...args] = body.slice(prefix.length).trim().split(/\s+/)
  if (!name) return
  const cmd = registry.commands.get(name.toLowerCase())
  if (!cmd) return
  ctx.usedPrefix = prefix

  // ───── Flags del plugin ─────
  if (cmd.owner && !isOwner) return reply(denied('Solo mi owner puede usar este comando'))
  if (cmd.group && !isGroup) return reply(denied('Este comando solo funciona en grupos'))
  if (cmd.private && isGroup) return reply(denied('Este comando solo funciona en privado'))

  if (cmd.admin || cmd.botAdmin) {
    const meta = await getGroup(sock, from)
    const botJids = [sock.user?.id, sock.user?.lid].filter(Boolean).map(jidNormalizedUser)
    const isAdmin = meta.participants.some(p => isSame(p, sender) && p.admin)
    const isBotAdmin = meta.participants.some(p => botJids.some(b => isSame(p, b)) && p.admin)
    if (cmd.admin && !isAdmin && !isOwner) return reply(denied('Solo los admins pueden usar esto'))
    if (cmd.botAdmin && !isBotAdmin) return reply(denied('Necesito ser admin para hacer esto'))
    ctx.isAdmin = isAdmin
    ctx.isBotAdmin = isBotAdmin
  }

  ctx.user = await getUser(sender, msg.pushName)
  ctx.args = args
  ctx.text = args.join(' ')
  ctx.command = name.toLowerCase()

  await cmd.run(ctx)
}
