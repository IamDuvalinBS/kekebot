import { card, usage } from '../../core/style.js'
import { getTarget, isBotJid, tag, getGroup, findParticipant, dropGroup, norm } from '../../core/utils.js'
import { Warn } from '../../core/database.js'

const MAX_WARNS = 3 // al llegar aquí, se expulsa

export default {
  name: 'warn',
  aliases: ['advertir', 'advertencia', 'warning'],
  description: `Advierte a alguien (${MAX_WARNS} advertencias = expulsión)`,
  group: true,
  admin: true,
  async run({ sock, msg, from, args, isBotAdmin, reply, usedPrefix: p }) {
    const target = getTarget(msg, args)
    if (!target) return reply(usage('WARN', `${p}warn @usuario <motivo>`, `${p}warn @usuario spam`))

    const part = findParticipant(await getGroup(sock, from), target)
    if (!part) return reply(card({ title: 'WARN', icon: '⚠️', intro: 'Ese usuario no está en el grupo' }))
    if (isBotJid(sock, norm(part.id))) return reply(card({ title: 'WARN', icon: '⚠️', intro: 'A mí no me puedes advertir 😼' }))
    if (part.admin) return reply(card({ title: 'WARN', icon: '⚠️', intro: 'No puedo advertir a un admin' }))

    const reason = args.filter(a => !/^@?\d{8,}$/.test(a)).join(' ').slice(0, 100) || 'Sin motivo'
    const jid = norm(part.id)
    const w = await Warn.findOneAndUpdate({ chat: from, jid }, { $inc: { count: 1 }, $set: { lastReason: reason } }, { upsert: true, new: true })

    if (w.count >= MAX_WARNS) {
      await Warn.deleteOne({ chat: from, jid })
      let kicked = false
      if (isBotAdmin) {
        try {
          await sock.groupParticipantsUpdate(from, [part.id], 'remove')
          dropGroup(from)
          kicked = true
        } catch {
          // sin permisos suficientes
        }
      }
      return reply(
        card({
          title: 'WARN',
          icon: '⚠️',
          intro: kicked ? `${tag(jid)} llegó al límite y fue expulsado` : `${tag(jid)} llegó al límite de advertencias`,
          fields: [['Motivo', reason, '📝'], ['Advertencias', `${MAX_WARNS}/${MAX_WARNS}`, '🚨']],
          outro: kicked ? 'LAS REGLAS SON LAS REGLAS' : 'NECESITO SER ADMIN PARA EXPULSARLO'
        }),
        { mentions: [part.id] }
      )
    }

    await reply(
      card({
        title: 'WARN',
        icon: '⚠️',
        intro: `${tag(jid)} recibió una advertencia`,
        fields: [['Motivo', reason, '📝'], ['Advertencias', `${w.count}/${MAX_WARNS}`, '🚨']],
        outro: 'CUIDADO CON LA SIGUIENTE'
      }),
      { mentions: [part.id] }
    )
  }
}
