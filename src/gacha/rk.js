import { spawnCard, cooldownCard } from '../../core/style.js'
import { pick, pickWeighted, fetchBuffer } from '../../core/utils.js'
import { RARITIES, findRarity } from '../../core/rarity.js'
import { THINGS } from '../../core/things.js'
import { getThingImage } from '../../core/images.js'
import { cooldownLeft } from '../../core/economy.js'
import { activeSpawn, setSpawn, pendingCard, startRoll, ticketLine } from '../../core/gacha.js'

export default {
  name: 'rk',
  aliases: ['randomkeke', 'rkeke', 'kekerandom'],
  description: 'Aparece un Keke random 🐱 (cooldown 20 min)',
  async run({ from, sender, user, reply, usedPrefix: p }) {
    const pending = await activeSpawn(from)
    if (pending) return reply(pendingCard(pending, p))

    const left = cooldownLeft(user, 'rk')
    if (left) return reply(cooldownCard('RANDOM KEKE', left, '¡Aún no puedes tirar otra vez!'))

    const rarity = pickWeighted(RARITIES)
    const pool = THINGS.filter(t => t.rarity === rarity.id)
    const thing = pick(pool.length ? pool : THINGS)

    const ticket = await startRoll(sender, 'rk') // cooldown + 1% de ticket
    await setSpawn(from, 'thing', thing.id)
    const caption = spawnCard({
      name: thing.name,
      emoji: thing.emoji,
      rarity: findRarity(thing.rarity),
      bonus: ticket ? [ticketLine(p)] : [],
      claimWith: `${p}c`
    })

    try {
      const url = await getThingImage(thing)
      if (url) return await reply({ image: await fetchBuffer(url), caption })
    } catch {
      // si falla la imagen, aparece igual solo con texto
    }
    await reply(caption)
  }
}
