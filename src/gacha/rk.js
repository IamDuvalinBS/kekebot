import { spawnCard } from '../../core/style.js'
import { pick, pickWeighted, fetchBuffer } from '../../core/utils.js'
import { RARITIES, findRarity } from '../../core/rarity.js'
import { THINGS } from '../../core/things.js'
import { getThingImage } from '../../core/images.js'
import { activeSpawn, setSpawn, pendingCard } from '../../core/gacha.js'

export default {
  name: 'rk',
  aliases: ['randomkeke'],
  description: 'Aparece un Keke random 🐱',
  async run({ from, reply, usedPrefix: p }) {
    const pending = await activeSpawn(from)
    if (pending) return reply(pendingCard(pending, p))

    const rarity = pickWeighted(RARITIES)
    const pool = THINGS.filter(t => t.rarity === rarity.id)
    const thing = pick(pool.length ? pool : THINGS)

    await setSpawn(from, 'thing', thing.id)
    const caption = spawnCard({ name: thing.name, emoji: thing.emoji, rarity: findRarity(thing.rarity), claimWith: `${p}c` })

    try {
      const url = await getThingImage(thing)
      if (url) return await reply({ image: await fetchBuffer(url), caption })
    } catch {
      // si falla la imagen, aparece igual solo con texto
    }
    await reply(caption)
  }
}
