import { card, cooldownCard, money } from '../../core/style.js'
import { rand, pick } from '../../core/utils.js'
import { cooldownLeft, setCooldown, withBuff } from '../../core/economy.js'
import { darXp } from '../../core/xp.js'

const COOLDOWN = 15 * 60_000
const SUCCESS_RATE = 0.55
const FINE = [500, 2_000] // multa si te atrapan

// Cada crimen paga distinto: [frase, mínimo, máximo]
const CRIMES = [
  ['Colaste una fiesta VIP y te llevaste la comida', 1_200, 2_000],
  ['Vendiste mapas falsos a unos turistas', 1_500, 2_500],
  ['Robaste una tienda de conveniencia', 1_800, 3_000],
  ['Hackeaste un cajero', 2_500, 3_800],
  ['Asaltaste un camión de dulces', 2_800, 4_200],
  ['Robaste una joyería', 3_200, 4_800]
]

export default {
  name: 'crime',
  aliases: ['crimen', 'delito', 'robarbanco'],
  description: 'Arriesga todo por Kekecoins',
  async run(ctx) {
    const { user, reply } = ctx
    const left = cooldownLeft(user, 'crime')
    if (left) return reply(cooldownCard('CRIME', left, '¡La policía te vigila!'))

    setCooldown(user, 'crime', COOLDOWN)

    if (Math.random() < SUCCESS_RATE) {
      const [crime, min, max] = pick(CRIMES)
      const { total, buff } = withBuff(user, rand(min, max))
      user.coins += total
      await user.save()
      const fields = [
        ['Crimen', crime, '😼'],
        ['Ganaste', money(total, '+'), '🪙']
      ]
      if (buff) fields.push(['Bufo', `+${Math.round(buff * 100)}%`, '🧥'])
      fields.push(['XP', '+35', '✨'])
      await reply(card({ title: 'CRIME', intro: '¡Saliste impune!', fields, outro: 'QUE NADIE SE ENTERE' }))
      return darXp(ctx, 35)
    }

    const fine = Math.min(user.coins, rand(...FINE))
    user.coins -= fine
    await user.save()
    await reply(
      card({
        title: 'CRIME',
        intro: '¡Te atraparon!',
        fields: [['Multa', money(fine, '-'), '🚓'], ['XP', '+10', '✨']],
        outro: 'LA PRÓXIMA SERÁ MEJOR'
      })
    )
    await darXp(ctx, 10)
  }
}
