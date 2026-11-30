import { card } from '../../core/style.js'
import { getTarget, tag } from '../../core/utils.js'
import { Warn } from '../../core/database.js'

export default {
  name: 'warns',
  aliases: ['advertencias', 'miswarns', 'listwarns'],
  description: 'Ver las advertencias de alguien',
  group: true,
  async run({ msg, from, sender, reply }) {
    const target = getTarget(msg) || sender
    const w = await Warn.findOne({ chat: from, jid: target })
    await reply(
      card({
        title: 'WARNS',
        icon: '⚠️',
        intro: `Advertencias de ${tag(target)}`,
        fields: [['Total', String(w?.count || 0), '🚨'], ...(w?.lastReason ? [['Último motivo', w.lastReason, '📝']] : [])],
        outro: 'PORTÉNSE BIEN'
      }),
      { mentions: [target] }
    )
  }
}
