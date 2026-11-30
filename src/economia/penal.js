import { usage, gameCard, card, money } from '../../core/style.js'
import { pick, parseAmount } from '../../core/utils.js'
import { takeCoins, addCoins } from '../../core/database.js'

const MIN_BET = 100
const WIN_CHANCE = 0.45 // al ganar recibes el doble de lo apostado
const MISSES = ['¡EL PORTERO LO ATAJÓ!', '¡LA PELOTA DIO EN EL PALO!', '¡TIRASTE AFUERA!', '¡SE FUE POR ARRIBA!']

export default {
  name: 'penal',
  aliases: ['penalty'],
  description: 'Apuesta en el penal ⚽',
  async run({ args, user, sender, reply, usedPrefix }) {
    const bet = parseAmount(args[0], user.coins)
    if (!args[0] || !Number.isFinite(bet) || bet < MIN_BET) {
      return reply(usage('PENAL', `${usedPrefix}penal <cantidad>`, `${usedPrefix}penal 5000`))
    }

    const after = await takeCoins(sender, bet)
    if (!after) {
      return reply(card({ title: 'PENAL', intro: 'No te alcanza para esa apuesta', fields: [['Balance', money(user.coins), '🪙']] }))
    }

    const win = Math.random() < WIN_CHANCE
    const final = win ? await addCoins(sender, bet * 2) : after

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
          win ? ['Ganaste', money(bet, '+'), '🪙'] : ['Perdiste', money(bet, '-'), '🪙'],
          ['Balance', money(final.coins), '🪙']
        ]
      })
    )
  }
}
