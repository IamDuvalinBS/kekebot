import { card, usage, money } from '../../core/style.js'
import { parseAmount } from '../../core/utils.js'
import { User } from '../../core/database.js'

export default {
  name: 'dep',
  aliases: ['d', 'deposit', 'depositar', 'depo'],
  description: 'Guarda dinero en el banco (dep all / cantidad)',
  async run({ args, user, sender, reply, usedPrefix: p }) {
    const amount = parseAmount(args[0], user.coins)
    if (!args[0] || !Number.isFinite(amount)) {
      return reply(usage('DEPOSITAR', `${p}dep <cantidad | all>`, `${p}dep 5000  /  ${p}d all`))
    }
    if (amount <= 0) {
      return reply(card({ title: 'DEPOSITAR', icon: '🏦', intro: 'No tienes dinero en mano para depositar', outro: 'USA .DAILY O .WORK' }))
    }

    const after = await User.findOneAndUpdate(
      { jid: sender, coins: { $gte: amount } },
      { $inc: { coins: -amount, bank: amount } },
      { new: true }
    )
    if (!after) {
      return reply(card({ title: 'DEPOSITAR', icon: '🏦', intro: 'No tienes tanto en mano', fields: [['En mano', money(user.coins), '👛']] }))
    }

    await reply(
      card({
        title: 'DEPOSITAR',
        icon: '🏦',
        intro: '¡Dinero guardado en el banco!',
        fields: [
          ['Depositaste', money(amount), '📥'],
          ['En mano', money(after.coins), '👛'],
          ['En banco', money(after.bank), '🏦']
        ],
        outro: 'AHORA NADIE PUEDE ROBARLO'
      })
    )
  }
}
