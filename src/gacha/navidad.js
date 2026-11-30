import { card, money } from '../../core/style.js'
import { config } from '../../core/config.js'
import { nowInTz, formatTime } from '../../core/utils.js'

const REWARD = 250_000 // antes 1,000,000

export default {
  name: 'navidad',
  aliases: ['xmas', 'regalo', 'navidad25'],
  description: 'Regalo de Navidad (1 vez al año)',
  async run({ user, reply }) {
    const now = nowInTz(config.timezone)
    const year = now.getFullYear()
    const isChristmas = now.getMonth() === 11 && [24, 25].includes(now.getDate())

    if (user.lastNavidad === year) {
      return reply(
        card({
          title: 'NAVIDAD',
          icon: '🎄',
          intro: '¡Ya reclamaste tu regalo de este año!',
          outro: 'TE ESPERO EN LA PRÓXIMA NAVIDAD'
        })
      )
    }

    if (!isChristmas) {
      const passed = now.getMonth() === 11 && now.getDate() > 25
      const target = new Date(passed ? year + 1 : year, 11, 24)
      return reply(
        card({
          title: 'NAVIDAD',
          icon: '🎄',
          intro: '¡Todavía no es Navidad!',
          fields: [['Faltan', formatTime(target - now), '🎁']],
          outro: 'SE RECLAMA EL 24 Y 25 DE DICIEMBRE'
        })
      )
    }

    user.coins += REWARD
    user.lastNavidad = year
    await user.save()

    await reply(
      card({
        title: 'NAVIDAD',
        icon: '🎄',
        intro: '¡Feliz Navidad!',
        fields: [['Regalo', money(REWARD, '+'), '🎁']],
        outro: 'QUE LA PASES MUY BIEN'
      })
    )
  }
}
