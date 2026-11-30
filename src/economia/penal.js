import { usage, gameCard, card, money } from '../../core/style.js'
import { pick } from '../../core/utils.js'
import { CASINO, lossRefund, parseBet } from '../../core/economy.js'
import { takeCoins, addCoins } from '../../core/database.js'

const WIN_CHANCE = 0.45 // al ganar recibes el doble de lo apostado
const MISSES = ['¡EL PORTERO LO ATAJÓ!', '¡LA PELOTA DIO EN EL PALO!', '¡TIRASTE AFUERA!', '¡SE FUE POR ARRIBA!']

export default {
  name: 'penal',
  aliases: ['penalty', 'penales', 'pk'],
  description: 'Apuesta en el penal ⚽',
  async run({ args, user, sender, reply, usedPrefix }) {
    const bet = parseBet(args[0], user.coins)
    if (!args[0] || !Number.isFinite(bet) || bet < CASINO.MIN_BET) {
      return reply(usage('PENAL', `${usedPrefix}penal <cantidad>`, `${usedPrefix}penal 5000`))
    }
    if (bet > CASINO.MAX_BET) return reply(card({ title: 'PENAL', intro: `La apuesta máxima es ${money(CASINO.MAX_BET)}`, fields: [['Tu apuesta', money(bet), '🪙']] }))

    const after = await takeCoins(sender, bet)
    if (!after) {
      return reply(card({ title: 'PENAL', intro: 'No te alcanza para esa apuesta', fields: [['Balance', money(user.coins), '🪙']] }))
    }

    const win = Math.random() < WIN_CHANCE
    const refund = lossRefund(bet)
    const final = win ? await addCoins(sender, bet * 2) : refund ? await addCoins(sender, refund) : after

    await reply(
      gameCard({
        title: 'PENAL',
        banner: '¡VAS A PATEAR EL PENAL!',
        bannerEmoji: '⚽',
        fields: [['Apuesta', money(bet), '🪙']],
        lines: [`${'_*~Tiras...~*_'} 🥅`],
        result: win ? '¡GOOOOOL!' : pick(MISSES),
        resultEmoji: win ? '🎉⚽' : '😿',
        resultFields: [
          win ? ['Ganaste', money(bet, '+'), '🪙'] : ['Perdiste', money(bet - refund, '-'), '🪙'],
          ...(win ? [] : [['Te quedó', money(refund), '🛟']]),
          ['Balance', money(final.coins), '🪙']
        ]
      })
    )
  }
}
