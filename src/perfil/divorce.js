import { card } from '../../core/style.js'
import { tag } from '../../core/utils.js'
import { User } from '../../core/database.js'

export default {
  name: 'divorce',
  aliases: ['divorcio', 'divorciar', 'divorciarse', 'separarse'],
  description: 'Divórciate de tu pareja',
  async run({ sender, user, reply }) {
    const partner = user.marriedTo
    if (!partner) return reply(card({ title: 'DIVORCE', icon: '💔', intro: 'No estás casado con nadie', outro: 'SOLTERO/A Y LIBRE' }))

    await User.updateOne({ jid: sender }, { $set: { marriedTo: null, marriedAt: null } })
    await User.updateOne({ jid: partner, marriedTo: sender }, { $set: { marriedTo: null, marriedAt: null } })

    await reply(
      card({
        title: 'DIVORCE',
        icon: '💔',
        intro: `Te divorciaste de ${tag(partner)}`,
        fields: [['Anillo', 'No se devuelve', '💍']],
        outro: 'A VECES ES LO MEJOR'
      }),
      { mentions: [partner] }
    )
  }
}
