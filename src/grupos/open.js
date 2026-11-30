import { card } from '../../core/style.js'

export default {
  name: 'open',
  aliases: ['abrir', 'abrirgrupo', 'opengroup'],
  description: 'Abre el grupo (todos pueden escribir)',
  group: true,
  admin: true,
  botAdmin: true,
  async run({ sock, from, reply }) {
    await sock.groupSettingUpdate(from, 'not_announcement')
    await reply(card({ title: 'GRUPO ABIERTO', icon: '🔓', intro: 'Ahora todos pueden escribir', outro: 'PORTÉNSE BIEN' }))
  }
}
