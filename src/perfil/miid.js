import { card } from '../../core/style.js'
import { tag, getGroup, findParticipant, idsOf, norm } from '../../core/utils.js'

export default {
  name: 'miid',
  aliases: ['id', 'identidad'],
  description: 'Tu identidad y rango en el bot',
  async run({ sock, msg, from, sender, isGroup, isOwner, isDueno, reply }) {
    const rango = isDueno ? ['Dueño', '💎'] : isOwner ? ['Owner', '👑'] : ['Usuario', '👤']

    // En algunos grupos WhatsApp entrega un @lid: se busca el número real
    let ids = [sender]
    if (isGroup) {
      const part = findParticipant(await getGroup(sock, from), sender)
      if (part) ids = [sender, ...idsOf(part)]
    }
    const phone = ids.map(norm).find(j => j.endsWith('@s.whatsapp.net'))

    await reply(
      card({
        title: 'MI ID',
        icon: '🪪',
        fields: [
          ['Nombre', msg.pushName || 'Sin nombre', '📛'],
          ['Usuario', tag(sender), '🔖'],
          ['Número', phone ? `+${phone.split(/[:@]/)[0]}` : 'No disponible', '📱'],
          ['Rango', rango[0], rango[1]]
        ]
      }),
      { mentions: [sender] }
    )
  }
}
