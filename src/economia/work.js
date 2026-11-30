import { card, cooldownCard, money } from '../../core/style.js'
import { rand, pick } from '../../core/utils.js'
import { cooldownLeft, setCooldown, withBuff } from '../../core/economy.js'

const COOLDOWN = 10 * 60_000
const JOBS = ['Programador', 'Repartidor', 'Chef', 'Streamer', 'Jardinero', 'Mecánico', 'Diseñador', 'Panadero']

export default {
  name: 'work',
  aliases: ['w'],
  description: 'Trabaja para ganar Kekecoins',
  async run({ user, reply }) {
    const left = cooldownLeft(user, 'work')
    if (left) return reply(cooldownCard('WORK', left, '¡Aún estás cansado!'))

    const { total, buff } = withBuff(user, rand(8_000, 20_000))
    user.coins += total
    setCooldown(user, 'work', COOLDOWN)
    await user.save()

    const fields = [
      ['Recompensa', money(total, '+'), '🪙'],
      ['Trabajo', pick(JOBS), '💼']
    ]
    if (buff) fields.push(['Bufo', `+${Math.round(buff * 100)}%`, '🧥'])

    await reply(card({ title: 'WORK', intro: '¡Terminaste tu jornada!', fields, outro: 'SIGUE ASÍ, CAMPEÓN' }))
  }
}
