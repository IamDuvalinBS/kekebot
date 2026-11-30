import { card, usage } from '../../core/style.js'
import { getTarget, tag, getGroup, findParticipant, idsOf } from '../../core/utils.js'
import { updateChat } from '../../core/database.js'

export default {
  name: 'unmute',
  aliases: ['desmutear', 'desilenciar', 'hablar'],
  description: 'Quita el silencio a alguien',
  group: true,
  admin: true,
  async run({ sock, msg, from, args, reply, usedPrefix: p }) {
    const target = getTarget(msg, args)
    if (!target) return reply(usage('UNMUTE', `${p}unmute @usuario`, `${p}unmute @usuario`))

    const part = findParticipant(await getGroup(sock, from), target)
    const ids = part ? idsOf(part) : [target]
    await updateChat(from, { $pull: { muted: { $in: ids } } })
    await reply(
      card({ title: 'UNMUTE', icon: '🔊', intro: `${tag(target)} ya puede hablar`, outro: 'PORTÉNSE BIEN' }),
      { mentions: [target] }
    )
  }
}
