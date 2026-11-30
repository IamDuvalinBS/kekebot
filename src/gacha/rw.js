import { spawnCard, card } from '../../core/style.js'
import { Waifu } from '../../core/database.js'
import { findRarity } from '../../core/rarity.js'
import { fetchBuffer } from '../../core/utils.js'
import { activeSpawn, setSpawn, pendingCard } from '../../core/gacha.js'

export default {
  name: 'rw',
  aliases: ['rollwaifu'],
  description: 'Aparece un personaje random',
  async run({ from, reply, usedPrefix: p }) {
    const pending = await activeSpawn(from)
    if (pending) return reply(pendingCard(pending, p))

    const [waifu] = await Waifu.aggregate([{ $match: { owner: null } }, { $sample: { size: 1 } }])
    if (!waifu) {
      return reply(card({ title: 'RANDOM WAIFU', intro: 'No quedan personajes disponibles', outro: 'EL OWNER DEBE AGREGAR MÁS' }))
    }

    await setSpawn(from, 'waifu', String(waifu._id))
    const caption = spawnCard({
      title: 'RANDOM WAIFU',
      name: waifu.name,
      emoji: '💖',
      rarity: findRarity(waifu.rarity),
      extra: [['Serie', waifu.source, '📚']],
      claimWith: `${p}c`
    })

    try {
      await reply({ image: await fetchBuffer(waifu.image), caption })
    } catch {
      await reply(caption) // si la imagen no carga, igual aparece el personaje
    }
  }
}
