import { card } from '../../core/style.js'

export default {
  name: 'ping',
  aliases: ['p', 'pong', 'latencia', 'speed'],
  description: 'Ver si estoy activo',
  async run({ msg, reply }) {
    const ms = Math.max(0, Date.now() - Number(msg.messageTimestamp) * 1000)
    await reply(
      card({
        title: 'PING',
        intro: '¡Estoy activo!',
        fields: [['Latencia', `${ms} ms`, '⚡']],
        outro: 'LISTO PARA AYUDARTE'
      })
    )
  }
}
