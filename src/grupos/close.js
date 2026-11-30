import { card } from '../../core/style.js'

export default {
  name: 'close',
  aliases: ['cerrar', 'cerrargrupo', 'closegroup'],
  description: 'Cierra el grupo (solo admins escriben)',
  group: true,
  admin: true,
  botAdmin: true,
  async run({ sock, from, reply }) {
    await sock.groupSettingUpdate(from, 'announcement')
    await reply(card({ title: 'GRUPO CERRADO', icon: '🔒', intro: 'Ahora solo los admins pueden escribir', outro: 'HASTA NUEVO AVISO' }))
  }
}
