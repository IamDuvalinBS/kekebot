import { card, usage } from '../../core/style.js'
import { getTarget, isBotJid, tag, getGroup, findParticipant, idsOf, norm } from '../../core/utils.js'
import { updateChat } from '../../core/database.js'

export default {
  name: 'mute',
  aliases: ['silenciar', 'callar', 'mutear'],
  description: 'Silencia a alguien (borro sus mensajes)',
  group: true,
  admin: true,
  botAdmin: true,

  // Borra los mensajes de los usuarios silenciados
  async before({ sock, msg, sender, isGroup, chat }) {
    if (!isGroup || !chat?.muted?.includes(sender)) return false
    try {
      await sock.sendMessage(msg.key.remoteJid, { delete: msg.key })
    } catch {
      // si no soy admin no puedo borrar; se ignora
    }
    return true
  },

  async run({ sock, msg, from, args, reply, usedPrefix: p }) {
    const target = getTarget(msg, args)
    if (!target) return reply(usage('MUTE', `${p}mute @usuario`, `${p}mute @usuario (o responde a su mensaje)`))

    const part = findParticipant(await getGroup(sock, from), target)
    if (!part) return reply(card({ title: 'MUTE', icon: '🔇', intro: 'Ese usuario no está en el grupo' }))
    if (isBotJid(sock, norm(part.id))) return reply(card({ title: 'MUTE', icon: '🔇', intro: 'No puedo silenciarme a mí mismo 😿' }))
    if (part.admin) return reply(card({ title: 'MUTE', icon: '🔇', intro: 'No puedo silenciar a un admin' }))

    await updateChat(from, { $addToSet: { muted: { $each: idsOf(part) } } })
    await reply(
      card({
        title: 'MUTE',
        icon: '🔇',
        intro: `${tag(part.id)} fue silenciado`,
        fields: [['Quitar', `${p}unmute @usuario`, '🔊']],
        outro: 'SUS MENSAJES SE BORRARÁN'
      }),
      { mentions: [part.id] }
    )
  }
}
