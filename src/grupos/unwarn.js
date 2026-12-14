import { card, usage } from '../../core/style.js'
import { getTarget, tag, getGroup, findParticipant, norm } from '../../core/utils.js'
import { Warn, MAX_WARNS } from '../../core/database.js'

export default {
  name: 'unwarn',
  aliases: ['delwarn', 'quitarwarn', 'perdonwarn'],
  description: 'Quita advertencias: 1, 2 o all (por defecto 1)',
  group: true,
  admin: true,
  async run({ sock, msg, from, args, reply, usedPrefix: p }) {
    const target = getTarget(msg, args)
    if (!target) return reply(usage('UNWARN', `${p}unwarn <1 | 2 | all> @usuario`, `${p}unwarn all @usuario`))

    const amount = args.map(a => a.toLowerCase()).find(a => a === 'all' || a === 'todo' || /^\d{1,2}$/.test(a)) || '1'
    const part = findParticipant(await getGroup(sock, from), target)
    const jid = part ? norm(part.id) : norm(target)
    const mention = part?.id || target

    const w = await Warn.findOne({ chat: from, jid, count: { $gt: 0 } })
    if (!w) return reply(card({ title: 'UNWARN', icon: '✅', intro: `${tag(jid)} no tiene advertencias`, outro: 'YA ESTÁ LIMPIO' }), { mentions: [mention] })

    const removed = amount === 'all' || amount === 'todo' ? w.count : Math.min(Number(amount) || 1, w.count)
    const left = w.count - removed
    if (left <= 0) await Warn.deleteOne({ _id: w._id })
    else await Warn.updateOne({ _id: w._id }, { $set: { count: left } })

    await reply(
      card({
        title: 'UNWARN',
        icon: '✅',
        intro: `Le quité ${removed} advertencia${removed === 1 ? '' : 's'} a ${tag(jid)}`,
        fields: [['Advertencias', `${Math.min(left, MAX_WARNS)}/${MAX_WARNS}`, '🚨']],
        outro: 'OTRA OPORTUNIDAD'
      }),
      { mentions: [mention] }
    )
  }
}
