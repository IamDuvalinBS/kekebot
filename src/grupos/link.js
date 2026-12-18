export default {
  name: 'link',
  aliases: ['linkgc', 'linkgrupo', 'enlace', 'grouplink'],
  description: 'Saca el link de invitación del grupo',
  group: true,
  admin: true,
  botAdmin: true,
  async run({ sock, from, reply }) {
    let code
    try {
      code = await sock.groupInviteCode(from)
    } catch {
      return reply('❌ No pude sacar el link. Revisa que siga siendo admin del grupo e inténtalo otra vez.')
    }
    if (!code) return reply('❌ WhatsApp no me dio el link del grupo.')
    await reply(`🔗 *Link del grupo*\n\nhttps://chat.whatsapp.com/${code}`)
  }
}
