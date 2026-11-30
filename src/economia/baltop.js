import { card, t, v } from '../../core/style.js'
import { config } from '../../core/config.js'
import { fmt } from '../../core/utils.js'
import { User } from '../../core/database.js'

const MEDALS = ['🥇', '🥈', '🥉']

export default {
  name: 'baltop',
  aliases: ['top'],
  description: 'Ranking de los más ricos',
  async run({ reply }) {
    const top = await User.find({ coins: { $gt: 0 } }).sort({ coins: -1 }).limit(10)

    const lines = top.length
      ? top.map((u, i) => `${MEDALS[i] || `${i + 1}.`} @${u.jid.split('@')[0]} » ${v(fmt(u.coins))} ${config.currencyEmoji}`)
      : [t('Aún no hay nadie en el ranking')]

    await reply(
      card({ title: 'BALTOP', icon: '🏆', intro: 'Los más ricos de Keke', lines, outro: '¿SERÁS EL PRÓXIMO?' }),
      { mentions: top.map(u => u.jid) }
    )
  }
}
