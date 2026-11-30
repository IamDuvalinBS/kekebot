import { spawnCard, card, cooldownCard } from '../../core/style.js'
import { Waifu } from '../../core/database.js'
import { findRarity } from '../../core/rarity.js'
import { fetchBuffer } from '../../core/utils.js'
import { cooldownLeft } from '../../core/economy.js'
import { activeSpawn, setSpawn, pendingCard, startRoll, ticketLine } from '../../core/gacha.js'

export default {
  name: 'rw',
  aliases: ['rollwaifu', 'waifu', 'randomwaifu'],
  description: 'Aparece un personaje random (cooldown 20 min)',
  async run({ from, sender, user, reply, usedPrefix: p }) {
    const pending = await activeSpawn(from)
    if (pending) return reply(pendingCard(pending, p))

    const left = cooldownLeft(user, 'rw')
    if (left) return reply(cooldownCard('RANDOM WAIFU', left, '¡Aún no puedes tirar otra vez!'))

    const [waifu] = await Waifu.aggregate([{ $match: { owner: null } }, { $sample: { size: 1 } }])
    if (!waifu) {
      return reply(card({ title: 'RANDOM WAIFU', intro: 'No quedan personajes disponibles', outro: 'EL OWNER DEBE AGREGAR MÁS' }))
    }

    const ticket = await startRoll(sender, 'rw') // cooldown + 1% de ticket
    await setSpawn(from, 'waifu', String(waifu._id))
    const caption = spawnCard({
      title: 'RANDOM WAIFU',
      name: waifu.name,
      emoji: '💖',
      rarity: findRarity(waifu.rarity),
      extra: [['Serie', waifu.source, '📚']],
      bonus: ticket ? [ticketLine(p)] : [],
      claimWith: `${p}c`
    })

    try {
      await reply({ image: await fetchBuffer(waifu.image), caption })
    } catch {
      await reply(caption) // si la imagen no carga, igual aparece el personaje
    }
  }
}
