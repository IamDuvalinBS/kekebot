import { card, cooldownCard, money } from '../../core/style.js'
import { rand, pick } from '../../core/utils.js'
import { cooldownLeft, setCooldown, withBuff } from '../../core/economy.js'
import { darXp } from '../../core/xp.js'

const COOLDOWN = 10 * 60_000

// Cada trabajo paga distinto. Agrega o quita líneas libremente: [frase, mínimo, máximo]
const JOBS = [
  ['Barriste una calle', 400, 600],
  ['Repartiste volantes bajo el sol', 400, 650],
  ['Lavaste platos en una fonda', 450, 700],
  ['Paseaste perros del vecindario', 500, 800],
  ['Vendiste dulces en el semáforo', 500, 850],
  ['Cuidaste un coche en la plaza', 550, 900],
  ['Repartiste pizzas en moto', 650, 1_000],
  ['Atendiste una tienda de abarrotes', 700, 1_050],
  ['Armaste muebles para un cliente', 800, 1_200],
  ['Cocinaste en un restaurante', 850, 1_250],
  ['Arreglaste la compu de un vecino', 900, 1_300],
  ['Diseñaste un logo para un emprendedor', 1_000, 1_400],
  ['Fuiste streamer por un día y te donaron', 700, 1_500],
  ['Programaste una página web para un cliente', 1_100, 1_500],
  ['Trabajaste para un millonario y te dio hasta propina', 1_400, 1_800]
]

export default {
  name: 'work',
  aliases: ['w', 'trabajar', 'trabajo', 'chambear'],
  description: 'Trabaja para ganar Kekecoins',
  async run(ctx) {
    const { user, reply } = ctx
    const left = cooldownLeft(user, 'work')
    if (left) return reply(cooldownCard('WORK', left, '¡Aún estás cansado!'))

    const [job, min, max] = pick(JOBS)
    const { total, buff } = withBuff(user, rand(min, max))
    user.coins += total
    setCooldown(user, 'work', COOLDOWN)
    await user.save()

    const fields = [
      ['Trabajo', job, '💼'],
      ['Recompensa', money(total, '+'), '🪙']
    ]
    if (buff) fields.push(['Bufo', `+${Math.round(buff * 100)}%`, '🧥'])
    fields.push(['XP', '+25', '✨'])

    await reply(card({ title: 'WORK', intro: '¡Terminaste tu jornada!', fields, outro: 'SIGUE ASÍ, CAMPEÓN' }))
    await darXp(ctx, 25)
  }
}
