// Stickers de acción: un sticker registrado por un admin ejecuta una acción en ese grupo
import mongoose from 'mongoose'
import { card } from './style.js'
import { getGroup, dropGroup, findParticipant, isSame, isBotJid, norm, tag } from './utils.js'
import { Warn, MAX_WARNS } from './database.js'

const schema = new mongoose.Schema({ chat: String, hash: String, action: String })
schema.index({ chat: 1, hash: 1 }, { unique: true })
export const StickerAction = mongoose.models.StickerAction || mongoose.model('StickerAction', schema)

export const ACCIONES = {
  cerrar: 'cierra el grupo', abrir: 'abre el grupo', tag: 'menciona a todos', link: 'manda el link',
  delmsg: 'borra el mensaje respondido', warn: 'advierte', unwarn: 'quita advertencias',
  kick: 'expulsa', promote: 'da admin', demote: 'quita admin'
}
export const hashDe = s => (s?.fileSha256 ? Buffer.from(s.fileSha256).toString('hex') : null)

export async function ejecutar({ sock, msg, from, sender, isOwner, reply }, action) {
  dropGroup(from)
  const meta = await getGroup(sock, from)
  const yo = findParticipant(meta, sender)
  if (!yo?.admin && !isOwner) return
  const botAdmin = meta.participants.some(p => p.admin && [p.id, p.lid, p.phoneNumber].some(j => j && isBotJid(sock, norm(j))))
  const aviso = (intro, mentions) => reply(card({ title: 'STICKER', icon: '🧷', intro }), mentions ? { mentions } : {})
  if (!botAdmin && !['tag', 'warn', 'unwarn'].includes(action)) return aviso('Necesito ser admin para hacer eso')

  const ci = msg.message.stickerMessage.contextInfo
  if (action === 'cerrar') return sock.groupSettingUpdate(from, 'announcement')
  if (action === 'abrir') return sock.groupSettingUpdate(from, 'not_announcement')
  if (action === 'link') return reply(`https://chat.whatsapp.com/${await sock.groupInviteCode(from)}`)
  if (action === 'tag') {
    const q = ci?.quotedMessage
    const text = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || '📣 Atención a todos'
    return sock.sendMessage(from, { text, mentions: meta.participants.map(p => p.id) })
  }

  if (!ci?.participant) return aviso('Manda el sticker *respondiendo* al mensaje de la persona')
  if (action === 'delmsg') {
    return sock.sendMessage(from, { delete: { remoteJid: from, fromMe: isBotJid(sock, norm(ci.participant)), id: ci.stanzaId, participant: ci.participant } })
  }

  const part = findParticipant(meta, ci.participant)
  if (!part) return aviso('Esa persona no está en el grupo')
  const jid = norm(part.id)
  if (isBotJid(sock, norm(ci.participant)) || isSame(part, sender)) return aviso('No puedo hacerle eso a esa persona')

  if (action === 'unwarn') {
    await Warn.deleteOne({ chat: from, jid })
    return aviso(`Advertencias de ${tag(jid)} borradas`, [part.id])
  }
  if (action === 'warn') {
    if (part.admin) return aviso('No puedo advertir a un admin')
    const w = await Warn.findOneAndUpdate({ chat: from, jid }, { $inc: { count: 1 }, $set: { lastReason: 'Sticker' } }, { upsert: true, new: true })
    if (w.count >= MAX_WARNS && botAdmin) {
      await sock.groupParticipantsUpdate(from, [part.id], 'remove')
      await Warn.deleteOne({ chat: from, jid })
      return aviso(`${tag(jid)} llegó al límite y fue expulsado`, [part.id])
    }
    return aviso(`${tag(jid)} recibió una advertencia (${w.count}/${MAX_WARNS})`, [part.id])
  }

  if (part.admin === 'superadmin') return aviso('No puedo hacerle eso al creador del grupo')
  await sock.groupParticipantsUpdate(from, [part.id], action === 'kick' ? 'remove' : action)
  dropGroup(from)
  return aviso(`Listo: ${ACCIONES[action]} → ${tag(jid)}`, [part.id])
}
