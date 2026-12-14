import { card } from '../../core/style.js'
import { tag } from '../../core/utils.js'
import { Warn, MAX_WARNS } from '../../core/database.js'

export default {
  name: 'warnlist',
  aliases: ['listawarns', 'advertidos'],
  description: 'Lista de usuarios advertidos del grupo',
  group: true,
  async run({ from, reply }) {
    const list = await Warn.find({ chat: from, count: { $gt: 0 } }).sort({ count: -1 }).limit(40).lean()
    if (!list.length) {
      return reply(card({ title: 'WARNLIST', icon: '📋', intro: 'Nadie tiene advertencias en este grupo', outro: 'QUÉ BUEN GRUPO' }))
    }
    await reply(
      card({
        title: 'WARNLIST',
        icon: '📋',
        intro: 'Usuarios advertidos',
        lines: list.map(w => `${tag(w.jid)} » ${Math.min(w.count, MAX_WARNS)}/${MAX_WARNS} 🚨`),
        outro: 'PORTÉNSE BIEN'
      }),
      { mentions: list.map(w => w.jid) }
    )
  }
}
