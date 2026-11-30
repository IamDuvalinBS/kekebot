import { card, t, v } from '../../core/style.js'
import { Waifu, getUser } from '../../core/database.js'
import { findRarity } from '../../core/rarity.js'
import { THINGS, findThing } from '../../core/things.js'
import { rarityRank } from '../../core/rarity.js'
import { getMentioned } from '../../core/utils.js'

const PAGE_SIZE = 15

export default {
  name: 'harem',
  aliases: ['coleccion', 'col', 'mykekes', 'waifus'],
  description: 'Ver tu colección',
  async run({ msg, args, sender, user, reply }) {
    const target = getMentioned(msg)[0] || sender
    const owner = target === sender ? user : await getUser(target)
    const page = Math.max(1, parseInt(args.find(a => /^\d+$/.test(a))) || 1)

    const total = await Waifu.countDocuments({ owner: target })
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
    const list = await Waifu.find({ owner: target })
      .sort({ rank: -1, name: 1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)

    const lines = list.map(w => `${findRarity(w.rarity).emoji} ${t(w.name)} - ${v(w.source)}`)
    if (!lines.length) lines.push(t(total ? 'Esa página está vacía' : 'Aún no tienes personajes'))

    // Cosas de .rk (solo en la primera página)
    const things = [...owner.things.entries()]
      .map(([id, n]) => ({ thing: findThing(id), n }))
      .filter(x => x.thing && x.n > 0)
      .sort((a, b) => rarityRank(b.thing.rarity) - rarityRank(a.thing.rarity))

    if (page === 1 && things.length) {
      lines.push('', t('COSAS'))
      for (const { thing, n } of things) lines.push(`${thing.emoji} ${t(thing.name)} » ${v(`x${n}`)} ${findRarity(thing.rarity).emoji}`)
    }

    const count = things.reduce((s, x) => s + x.n, 0)
    await reply(
      card({
        title: 'HAREM',
        icon: '💖',
        intro: target === sender ? 'Esta es tu colección' : `Colección de @${target.split('@')[0]}`,
        fields: [
          ['Personajes', String(total), '💖'],
          ['Cosas', `${count} (${things.length}/${THINGS.length} tipos)`, '🎁'],
          ['Página', `${page}/${pages}`, '📖']
        ],
        lines,
        outro: 'SIGUE COLECCIONANDO'
      }),
      { mentions: target === sender ? [] : [target] }
    )
  }
}
