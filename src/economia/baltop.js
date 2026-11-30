import { card, t, v } from '../../core/style.js'
import { config } from '../../core/config.js'
import { fmt, tag } from '../../core/utils.js'
import { User } from '../../core/database.js'

const MEDALS = ['🥇', '🥈', '🥉']
const total = { $add: [{ $ifNull: ['$coins', 0] }, { $ifNull: ['$bank', 0] }] } // mano + banco

export default {
  name: 'baltop',
  aliases: ['top', 'ranking', 'lb', 'leaderboard', 'ricos'],
  description: 'Ranking de los más ricos (etiqueta a todos)',
  async run({ sender, user, reply }) {
    const top = await User.aggregate([
      { $addFields: { total } },
      { $match: { total: { $gt: 0 } } },
      { $sort: { total: -1 } },
      { $limit: 10 }
    ])

    const lines = top.length
      ? top.map((u, i) => `${MEDALS[i] || `${i + 1}.`} ${tag(u.jid)} » ${v(fmt(u.total))} ${config.currencyEmoji}`)
      : [t('Aún no hay nadie en el ranking')]

    // Tu posición (si no estás en el top 10)
    const mine = (user.coins || 0) + (user.bank || 0)
    const mentions = top.map(u => u.jid)
    if (mine > 0 && !top.some(u => u.jid === sender)) {
      const [{ n } = { n: 0 }] = await User.aggregate([{ $addFields: { total } }, { $match: { total: { $gt: mine } } }, { $count: 'n' }])
      lines.push('', `${t('Tu posición')} » ${v(`#${n + 1}`)} ${tag(sender)} · ${v(fmt(mine))} ${config.currencyEmoji}`)
      mentions.push(sender)
    }

    await reply(card({ title: 'BALTOP', icon: '🏆', intro: 'Los más ricos de Keke', lines, outro: '¿SERÁS EL PRÓXIMO?' }), { mentions })
  }
}
