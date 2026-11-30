import { usage, gameCard, card, money } from '../../core/style.js'
import { CASINO, lossRefund, parseBet } from '../../core/economy.js'
import { takeCoins, addCoins } from '../../core/database.js'

const WIN_CHANCE = 0.48 // al ganar recibes el doble de lo apostado
const CARA = ['cara', 'heads', 'h']
const CRUZ = ['cruz', 'tails', 't', 'x']

export default {
  name: 'coinflip',
  aliases: ['cf', 'flip', 'moneda', 'coin', 'cara', 'cruz'],
  description: 'Lanza una moneda y apuesta 🪙',
  async run({ args, command, user, sender, reply, usedPrefix: p }) {
    // .coinflip cara 5000  |  .cf 5000 cruz  |  .cara 5000
    let side = command === 'cara' ? 'cara' : command === 'cruz' ? 'cruz' : null
    let bet = NaN
    for (const a of args) {
      const w = a.toLowerCase()
      if (CARA.includes(w)) side = 'cara'
      else if (CRUZ.includes(w)) side = 'cruz'
      else if (Number.isNaN(bet)) bet = parseBet(w, user.coins)
    }
    if (!side || !Number.isFinite(bet) || bet < CASINO.MIN_BET) {
      return reply(usage('COINFLIP', `${p}coinflip <cara|cruz> <cantidad>`, `${p}cf cruz 5000  /  ${p}cara all`))
    }
    if (bet > CASINO.MAX_BET) return reply(card({ title: 'COINFLIP', intro: `La apuesta máxima es ${money(CASINO.MAX_BET)}`, fields: [['Tu apuesta', money(bet), '🪙']] }))

    const after = await takeCoins(sender, bet)
    if (!after) {
      return reply(card({ title: 'COINFLIP', intro: 'No te alcanza para esa apuesta', fields: [['En mano', money(user.coins), '👛']] }))
    }

    const win = Math.random() < WIN_CHANCE
    const result = win ? side : side === 'cara' ? 'cruz' : 'cara'
    const refund = lossRefund(bet)
    const final = win ? await addCoins(sender, bet * 2) : refund ? await addCoins(sender, refund) : after

    await reply(
      gameCard({
        title: 'COINFLIP',
        banner: '¡LA MONEDA GIRA!',
        bannerEmoji: '🪙',
        fields: [
          ['Apuesta', money(bet), '🪙'],
          ['Elegiste', side.toUpperCase(), '👆']
        ],
        lines: [`${'_*~Girando...~*_'} 🌀`],
        result: `¡SALIÓ ${result.toUpperCase()}!`,
        resultEmoji: win ? '🎉' : '😿',
        resultFields: [
          win ? ['Ganaste', money(bet, '+'), '🪙'] : ['Perdiste', money(bet - refund, '-'), '🪙'],
          ...(win ? [] : [['Te quedó', money(refund), '🛟']]),
          ['En mano', money(final.coins), '👛']
        ]
      })
    )
  }
}
