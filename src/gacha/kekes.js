import { card } from '../../core/style.js'
import { TICKET_CHANCE } from '../../core/gacha.js'

export default {
  name: 'kekes',
  aliases: ['tickets', 'ticket', 'keketicket', 'mistickets'],
  description: 'Ver tus tickets 🎟️ (sirven para .bomkes)',
  async run({ user, reply, usedPrefix: p }) {
    await reply(
      card({
        title: 'KEKES',
        icon: '🎟️',
        intro: 'Estos son tus tickets',
        fields: [
          ['Tickets', String(user.tickets || 0), '🎟️'],
          ['Anillos', String(user.rings || 0), '💍'],
          ['Prob. de ticket', `${TICKET_CHANCE * 100}% por tirada de ${p}rw o ${p}rk`, '🍀'],
          ['Úsalos en', `${p}bomkes`, '💣']
        ],
        outro: 'SALEN SOLOS AL USAR .RW O .RK'
      })
    )
  }
}
