import { card, cooldownCard, money } from '../../core/style.js'
import { rand, pickWeighted } from '../../core/utils.js'
import { cooldownLeft, setCooldown, withBuff } from '../../core/economy.js'
import { darXp } from '../../core/xp.js'

const COOLDOWN = 20 * 60_000
const ORES = [
  { name: 'Carbón', emoji: '⚫', weight: 40, min: 800, max: 1_500 },
  { name: 'Hierro', emoji: '🔩', weight: 30, min: 1_500, max: 2_500 },
  { name: 'Oro', emoji: '🥇', weight: 18, min: 2_500, max: 4_500 },
  { name: 'Diamante', emoji: '💎', weight: 9, min: 5_000, max: 9_000 },
  { name: 'Esmeralda', emoji: '💚', weight: 3, min: 8_000, max: 14_000 }
]

export default {
  name: 'mine',
  aliases: ['minar', 'mina', 'picar'],
  description: 'Mina minerales y véndelos',
  async run(ctx) {
    const { user, reply } = ctx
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
    fields.push(['XP', '+30', '✨'])

    await reply(card({ title: 'MINE', intro: '¡Encontraste algo en la mina!', fields, outro: 'SIGUE CAVANDO' }))
    await darXp(ctx, 30)
  }
}
