import { card } from '../../core/style.js'
import { Spawn, Waifu } from '../../core/database.js'
import { findRarity } from '../../core/rarity.js'
import { findThing } from '../../core/things.js'

export default {
  name: 'c',
  aliases: ['claim', 'reclamar', 'reclama', 'cl'],
  description: 'Reclamarlo',
  async run({ from, sender, user, reply, usedPrefix: p }) {
    // findOneAndDelete es atómico: solo UNA persona puede reclamar
    const spawn = await Spawn.findOneAndDelete({ chat: from, expiresAt: { $gt: new Date() } })
    if (!spawn) {
      return reply(
        card({ title: 'RECLAMAR', intro: 'No hay nada para reclamar', fields: [['Prueba con', `${p}rw o ${p}rk`, '💡']] })
      )
    }

    if (spawn.kind === 'waifu') {
      const w = await Waifu.findOneAndUpdate(
        { _id: spawn.ref, owner: null },
        { owner: sender, claimedAt: new Date() },
        { new: true }
      )
      if (!w) return reply(card({ title: 'RECLAMAR', intro: 'Alguien más se lo llevó antes' }))
      const r = findRarity(w.rarity)
      return reply(
        card({
          title: 'RECLAMADO',
          intro: `¡Reclamaste a ${w.name}!`,
          fields: [['Rareza', r.name, r.emoji], ['Serie', w.source, '📚']],
          outro: `REVISA TU ${p.toUpperCase()}HAREM`
        })
      )
    }

    const thing = findThing(spawn.ref)
    if (!thing) return reply(card({ title: 'RECLAMAR', intro: 'Eso ya no existe' }))
    user.things.set(thing.id, (user.things.get(thing.id) || 0) + 1)
    await user.save()
    const r = findRarity(thing.rarity)
    await reply(
      card({
        title: 'RECLAMADO',
        intro: `¡Reclamaste "${thing.name}"!`,
        fields: [
          ['Rareza', r.name, r.emoji],
          ['Tienes', String(user.things.get(thing.id)), thing.emoji]
        ],
        outro: `REVISA TU ${p.toUpperCase()}HAREM`
      })
    )
  }
}
