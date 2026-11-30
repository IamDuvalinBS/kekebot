import { card, cooldownCard, money } from '../../core/style.js'
import { rand, pick } from '../../core/utils.js'
import { cooldownLeft, setCooldown, withBuff } from '../../core/economy.js'

const COOLDOWN = 15 * 60_000
const SUCCESS_RATE = 0.55
const CRIMES = ['Robaste una tienda', 'Hackeaste un cajero', 'Vendiste mapas falsos', 'Colaste una fiesta VIP']

export default {
  name: 'crime',
  aliases: ['crimen'],
  description: 'Arriesga todo por Kekecoins',
  async run({ user, reply }) {
    const left = cooldownLeft(user, 'crime')
    if (left) return reply(cooldownCard('CRIME', left, '¡La policía te vigila!'))

    setCooldown(user, 'crime', COOLDOWN)

    if (Math.random() < SUCCESS_RATE) {
      const { total, buff } = withBuff(user, rand(15_000, 40_000))
      user.coins += total
      await user.save()
      const fields = [
        ['Ganaste', money(total, '+'), '🪙'],
        ['Crimen', pick(CRIMES), '😼']
      ]
      if (buff) fields.push(['Bufo', `+${Math.round(buff * 100)}%`, '🧥'])
      return reply(card({ title: 'CRIME', intro: '¡Saliste impune!', fields, outro: 'QUE NADIE SE ENTERE' }))
    }

    const fine = Math.min(user.coins, rand(5_000, 20_000))
    user.coins -= fine
    await user.save()
    await reply(
      card({
        title: 'CRIME',
        intro: '¡Te atraparon!',
        fields: [['Multa', money(fine, '-'), '🚓']],
        outro: 'LA PRÓXIMA SERÁ MEJOR'
      })
    )
  }
}
