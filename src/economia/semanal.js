import { card, cooldownCard, money } from '../../core/style.js'
import { cooldownLeft, setCooldown } from '../../core/economy.js'

const WEEK = 7 * 86_400_000
const REWARD = 60_000 // antes 250,000

export default {
  name: 'semanal',
  aliases: ['weekly', 'semana', 'semanalmente'],
  description: 'Recompensa semanal',
  async run({ user, reply }) {
    const left = cooldownLeft(user, 'semanal')
    if (left) return reply(cooldownCard('SEMANAL', left, '¡Ya reclamaste tu recompensa semanal!'))

    user.coins += REWARD
    setCooldown(user, 'semanal', WEEK)
    await user.save()

    await reply(
      card({
        title: 'SEMANAL',
        intro: '¡Has reclamado tu recompensa semanal!',
        fields: [['Recompensa', money(REWARD, '+'), '🪙']],
        outro: 'NOS VEMOS LA PRÓXIMA SEMANA'
      })
    )
  }
}
