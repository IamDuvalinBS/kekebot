import { card, usage, money } from '../../core/style.js'
import { parseAmount } from '../../core/utils.js'
import { User } from '../../core/database.js'

export default {
  name: 'retirar',
  aliases: ['r', 'with', 'withdraw', 'retiro', 'sacar', 'wd'],
  description: 'Saca dinero del banco (retirar all / cantidad)',
  async run({ args, user, sender, reply, usedPrefix: p }) {
    const bank = user.bank || 0
    const amount = parseAmount(args[0], bank)
    if (!args[0] || !Number.isFinite(amount)) {
      return reply(usage('RETIRAR', `${p}retirar <cantidad | all>`, `${p}retirar 5000  /  ${p}with all`))
    }
    if (amount <= 0) {
      return reply(card({ title: 'RETIRAR', icon: '🏦', intro: 'No tienes dinero en el banco', outro: `USA ${p.toUpperCase()}DEP PARA GUARDAR` }))
    }

    const after = await User.findOneAndUpdate(
      { jid: sender, bank: { $gte: amount } },
      { $inc: { bank: -amount, coins: amount } },
      { new: true }
    )
    if (!after) {
      return reply(card({ title: 'RETIRAR', icon: '🏦', intro: 'No tienes tanto en el banco', fields: [['En banco', money(bank), '🏦']] }))
    }

    await reply(
      card({
        title: 'RETIRAR',
        icon: '🏦',
        intro: '¡Dinero retirado!',
        fields: [
          ['Retiraste', money(amount), '📤'],
          ['En mano', money(after.coins), '👛'],
          ['En banco', money(after.bank), '🏦']
        ],
        outro: 'CUIDADO, AHORA PUEDEN ROBARTE'
      })
    )
  }
}
