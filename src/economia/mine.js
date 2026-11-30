import { card, cooldownCard, money } from '../../core/style.js'
import { rand, pickWeighted } from '../../core/utils.js'
import { cooldownLeft, setCooldown, withBuff } from '../../core/economy.js'

const COOLDOWN = 20 * 60_000
const ORES = [
  { name: 'Carbón', emoji: '⚫', weight: 40, min: 3_000, max: 6_000 },
  { name: 'Hierro', emoji: '🔩', weight: 30, min: 6_000, max: 10_000 },
  { name: 'Oro', emoji: '🥇', weight: 18, min: 10_000, max: 18_000 },
  { name: 'Diamante', emoji: '💎', weight: 9, min: 20_000, max: 35_000 },
  { name: 'Esmeralda', emoji: '💚', weight: 3, min: 30_000, max: 50_000 }
]

export default {
  name: 'mine',
  aliases: ['minar'],
  description: 'Mina minerales y véndelos',
  async run({ user, reply }) {
    const left = cooldownLeft(user, 'mine')
    if (left) return reply(cooldownCard('MINE', left, '¡Tu pico está descansando!'))

    const ore = pickWeighted(ORES)
    const { total, buff } = withBuff(user, rand(ore.min, ore.max))
    user.coins += total
    setCooldown(user, 'mine', COOLDOWN)
    await user.save()

    const fields = [
      ['Mineral', ore.name, ore.emoji],
      ['Recompensa', money(total, '+'), '🪙']
    ]
    if (buff) fields.push(['Bufo', `+${Math.round(buff * 100)}%`, '🧥'])

    await reply(card({ title: 'MINE', intro: '¡Encontraste algo en la mina!', fields, outro: 'SIGUE CAVANDO' }))
  }
}
