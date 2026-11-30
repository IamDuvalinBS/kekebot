import { card, cooldownCard, usage, money } from '../../core/style.js'
import { rand, getTarget, isBotJid, tag } from '../../core/utils.js'
import { User, getUser, takeCoins, addCoins } from '../../core/database.js'
import { cooldownLeft } from '../../core/economy.js'

const COOLDOWN = 30 * 60_000 // entre robos
const PROTECTION = 15 * 60_000 // la víctima queda protegida después de un robo
const SUCCESS_RATE = 0.45
const MIN_VICTIM = 1_000 // dinero EN MANO mínimo que debe tener la víctima
const STEAL_PCT = [10, 30] // % del dinero en mano que se roba
const MAX_STEAL = 40_000 // tope por robo
const FINE = [2_000, 8_000] // multa si te atrapan (se la llevas a la víctima)

export default {
  name: 'rob',
  aliases: ['robar', 'robo', 'steal', 'atracar'],
  description: 'Roba dinero en mano a otro usuario',
  async run({ msg, sock, sender, user, reply, usedPrefix: p }) {
    const target = getTarget(msg)
    if (!target) return reply(usage('ROB', `${p}rob @usuario`, `${p}robar @usuario (o responde a su mensaje)`))
    if (target === sender) return reply(card({ title: 'ROB', icon: '🥷', intro: 'No puedes robarte a ti mismo' }))
    if (isBotJid(sock, target)) return reply(card({ title: 'ROB', icon: '🥷', intro: 'Conmigo no, travieso', outro: 'ESTOY VIGILANDO' }))

    const left = cooldownLeft(user, 'rob')
    if (left) return reply(cooldownCard('ROB', left, '¡La policía te está buscando!'))

    const victim = await getUser(target)
    const guard = cooldownLeft(victim, 'robbed')
    if (guard) {
      return reply(
        card({ title: 'ROB', icon: '🥷', intro: `${tag(target)} acaba de ser robado y está protegido`, fields: [['Protegido', `${Math.ceil(guard / 60000)} min`, '🛡️']] }),
        { mentions: [target] }
      )
    }
    if ((victim.coins || 0) < MIN_VICTIM) {
      return reply(
        card({
          title: 'ROB',
          icon: '🥷',
          intro: `${tag(target)} no tiene dinero en mano`,
          fields: [['Consejo', 'Lo del banco no se puede robar', '🏦']],
          outro: 'BUSCA OTRA VÍCTIMA'
        }),
        { mentions: [target] }
      )
    }

    await User.updateOne({ jid: sender }, { $set: { 'cooldowns.rob': Date.now() + COOLDOWN } })

    // ───── Robo exitoso ─────
    if (Math.random() < SUCCESS_RATE) {
      const amount = Math.max(1, Math.min(Math.floor((victim.coins * rand(...STEAL_PCT)) / 100), MAX_STEAL))
      const taken = await User.findOneAndUpdate(
        { jid: target, coins: { $gte: amount } },
        { $inc: { coins: -amount }, $set: { 'cooldowns.robbed': Date.now() + PROTECTION } }
      )
      if (!taken) {
        return reply(card({ title: 'ROB', icon: '🥷', intro: 'Alguien se te adelantó y ya no quedaba nada' }))
      }
      const mine = await addCoins(sender, amount)
      return reply(
        card({
          title: 'ROB',
          icon: '🥷',
          intro: `¡Le robaste a ${tag(target)}!`,
          fields: [
            ['Robaste', money(amount, '+'), '💰'],
            ['En mano', money(mine.coins), '👛']
          ],
          outro: 'CORRE ANTES DE QUE TE VEAN'
        }),
        { mentions: [target] }
      )
    }

    // ───── Te atraparon ─────
    const fine = Math.min(user.coins || 0, rand(...FINE))
    if (fine > 0 && (await takeCoins(sender, fine))) await addCoins(target, fine)
    await reply(
      card({
        title: 'ROB',
        icon: '🥷',
        intro: `¡${tag(target)} te atrapó!`,
        fields: [['Multa', money(fine, '-'), '🚓']],
        outro: 'LA PRÓXIMA SERÁ MEJOR'
      }),
      { mentions: [target] }
    )
  }
}
