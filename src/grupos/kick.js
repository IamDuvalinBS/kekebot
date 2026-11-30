import { card, usage } from '../../core/style.js'
import { getTarget, isBotJid, tag, getGroup, findParticipant, idsOf, dropGroup, norm } from '../../core/utils.js'
import { updateChat } from '../../core/database.js'

export default {
  name: 'kick',
  aliases: ['ban', 'banear', 'expulsar', 'echar', 'remover'],
  description: 'Saca a alguien del grupo (.ban también le prohíbe volver)',
  group: true,
  admin: true,
  botAdmin: true,
  async run({ sock, msg, from, args, command, config, reply, usedPrefix: p }) {
    const permanent = ['ban', 'banear'].includes(command)
    const title = permanent ? 'BAN' : 'KICK'
    const target = getTarget(msg, args)
    if (!target) return reply(usage(title, `${p}${command} @usuario`, `${p}${command} @usuario (o responde a su mensaje)`))

    const meta = await getGroup(sock, from)
    const part = findParticipant(meta, target)
    if (!part) return reply(card({ title, icon: '🚫', intro: 'Ese usuario no está en el grupo' }))
    if (isBotJid(sock, norm(part.id))) return reply(card({ title, icon: '🚫', intro: 'No puedo sacarme a mí mismo 😿' }))
    if (part.admin) return reply(card({ title, icon: '🚫', intro: 'No puedo sacar a un admin', outro: 'QUÍTALE EL ADMIN PRIMERO' }))
    if (config.owners.includes(norm(part.id).split('@')[0])) return reply(card({ title, icon: '🚫', intro: 'Ese es mi owner, ni de broma' }))

    await sock.groupParticipantsUpdate(from, [part.id], 'remove')
    dropGroup(from)
    if (permanent) await updateChat(from, { $addToSet: { banned: { $each: idsOf(part) } } })

    await reply(
      card({
        title,
        icon: '🚫',
        intro: permanent ? `${tag(part.id)} fue baneado del grupo` : `${tag(part.id)} fue expulsado`,
        fields: permanent ? [['Si vuelve', 'lo saco otra vez', '🔒'], ['Desbanear', `${p}unban <número>`, '🔓']] : [],
        outro: 'RESPETEN LAS REGLAS'
      }),
      { mentions: [part.id] }
    )
  }
}
