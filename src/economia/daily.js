import { card, cooldownCard, money, note } from '../../core/style.js'

const DAY = 86_400_000
const BASE = 10_000 // día 1 (antes 30,000)
const STEP = 250 // + por cada día de racha
const MAX = 25_000 // tope (antes 100,000)

export default {
  name: 'daily',
  aliases: ['diario', 'dia', 'dailyreward'],
  description: 'Recompensa diaria con racha',
  async run({ user, reply }) {
    const left = user.lastDaily + DAY - Date.now()
    if (left > 0) return reply(cooldownCard('DAILY', left, '¡Ya reclamaste tu recompensa!'))

    const lost = user.lastDaily > 0 && Date.now() - user.lastDaily > 2 * DAY
    user.streak = user.lastDaily && !lost ? user.streak + 1 : 1

    const reward = Math.min(MAX, BASE + STEP * (user.streak - 1))
    user.coins += reward
    user.lastDaily = Date.now()
    await user.save()

    const lines = []
    if (lost) lines.push(note('¡Has perdido tu racha de días!', '😿'))
    if (reward >= MAX) lines.push(note('¡Llegaste al máximo de recompensa!', '🏆'))

    await reply(
      card({
        title: 'DAILY',
        intro: '¡Has reclamado tu recompensa diaria!',
        fields: [
          ['Recompensa', money(reward, '+'), '🪙'],
          ['Día', String(user.streak), '📅']
        ],
        lines,
        outro: lost ? 'EMPIEZA DE NUEVO, TU PUEDES' : 'VUELVE MAÑANA POR MÁS'
      })
    )
  }
}
