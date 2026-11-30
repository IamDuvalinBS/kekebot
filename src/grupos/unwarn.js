import { card, usage } from '../../core/style.js'
import { getTarget, tag } from '../../core/utils.js'
import { Warn } from '../../core/database.js'

export default {
  name: 'unwarn',
  aliases: ['delwarn', 'quitarwarn', 'perdonwarn'],
  description: 'Quita una advertencia',
  group: true,
  admin: true,
  async run({ msg, from, args, reply, usedPrefix: p }) {
    const target = getTarget(msg, args)
    if (!target) return reply(usage('UNWARN', `${p}unwarn @usuario`, `${p}unwarn @usuario`))

    const w = await Warn.findOneAndUpdate({ chat: from, jid: target, count: { $gt: 0 } }, { $inc: { count: -1 } }, { new: true })
    await reply(
      card({
        title: 'UNWARN',
        icon: '✅',
        intro: w ? `Le quité una advertencia a ${tag(target)}` : `${tag(target)} no tiene advertencias`,
        fields: w ? [['Advertencias', String(w.count), '🚨']] : [],
        outro: 'OTRA OPORTUNIDAD'
      }),
      { mentions: [target] }
    )
  }
}
