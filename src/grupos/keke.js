import { card } from '../../core/style.js'
import { updateChat } from '../../core/database.js'

const ON = ['on', 'activar', 'encender', 'prender', '1']
const OFF = ['off', 'desactivar', 'apagar', '0']

export default {
  name: 'keke',
  aliases: ['kekebot', 'bot'],
  description: 'Enciende o apaga el bot en este grupo (on/off)',
  group: true,
  admin: true,
  async run({ args, from, chat, reply, usedPrefix: p }) {
    const opt = (args[0] || '').toLowerCase()

    if (ON.includes(opt)) {
      await updateChat(from, { $set: { botOff: false } })
      return reply(card({ title: 'KEKE', icon: '💚', intro: '¡Keke Bot encendido en este grupo!', outro: 'A DISFRUTAR' }))
    }
    if (OFF.includes(opt)) {
      await updateChat(from, { $set: { botOff: true } })
      return reply(card({ title: 'KEKE', icon: '💤', intro: 'Keke Bot apagado en este grupo', fields: [['Para volver', `${p}keke on`, '💡']], outro: 'HASTA PRONTO' }))
    }

    await reply(
      card({
        title: 'KEKE',
        icon: chat?.botOff ? '💤' : '💚',
        intro: `Keke Bot está ${chat?.botOff ? 'apagado' : 'encendido'} aquí`,
        fields: [['Usa', `${p}keke on  /  ${p}keke off`, '💡']],
        outro: 'SOLO ADMINS'
      })
    )
  }
}
