import { card } from '../../core/style.js'
import { jidNormalizedUser } from '../../core/baileys.js'
import { getGroup, findParticipant, isSame, tag, dropGroup } from '../../core/utils.js'
import { updateChat } from '../../core/database.js'

const ON = ['on', 'activar', 'encender', 'prender', '1']
const OFF = ['off', 'desactivar', 'apagar', '0']

// Enlaces de invitación a grupos de WhatsApp
const INVITE = /chat\.whatsapp\.com\/([A-Za-z0-9]{20,24})/i

// Código de invitación del propio grupo (caché de 10 min) para permitir su enlace
const invites = new Map()
async function inviteCode(sock, group) {
  const hit = invites.get(group)
  if (hit && hit.at + 600_000 > Date.now()) return hit.code
  try {
    const code = await sock.groupInviteCode(group)
    if (code) invites.set(group, { code, at: Date.now() })
    return code || null
  } catch {
    return null
  }
}

export default {
  name: 'antilink',
  aliases: ['antienlace', 'antienlaces'],
  description: 'Expulsa a quien envíe enlaces de otros grupos (on/off)',
  group: true,
  admin: true,
  botAdmin: true,

  // Con el antilink activo: si alguien manda un enlace de OTRO grupo, lo expulsa.
  // No afecta a admins, al owner, ni al enlace de este mismo grupo.
  async before({ sock, msg, body, from, sender, isGroup, isOwner, chat }) {
    if (!isGroup || msg.key.fromMe || isOwner || !chat?.antilink) return false
    const m = INVITE.exec(body)
    if (!m) return false

    const meta = await getGroup(sock, from)
    const botJids = [sock.user?.id, sock.user?.lid].filter(Boolean).map(jidNormalizedUser)
    if (!meta.participants.some(p => p.admin && botJids.some(b => isSame(p, b)))) return false // sin admin no puedo expulsar

    const author = findParticipant(meta, sender)
    if (author?.admin || (await inviteCode(sock, from)) === m[1]) return false

    const who = author?.id || sender
    try {
      await sock.groupParticipantsUpdate(from, [who], 'remove')
    } catch {
      return false
    }
    dropGroup(from)
    await sock
      .sendMessage(
        from,
        {
          text: card({
            title: 'ANTILINK',
            icon: '🛡️',
            intro: `${tag(who)} fue eliminado por enviar un enlace de otro grupo`,
            outro: 'NADA DE SPAM AQUÍ'
          }),
          mentions: [who]
        }
      )
      .catch(() => {})
    return true
  },

  async run({ from, sender, chat, args, reply, usedPrefix: p }) {
    const opt = (args[0] || '').toLowerCase()
    const active = !!chat?.antilink

    if (ON.includes(opt) || OFF.includes(opt)) {
      const turnOn = ON.includes(opt)
      if (turnOn === active) {
        return reply(card({ title: 'ANTILINK', icon: '🛡️', intro: `Ya estaba ${active ? 'activado' : 'desactivado'}` }))
      }
      await updateChat(from, { $set: { antilink: turnOn } })
      return reply(
        card({
          title: `ANTILINK ${turnOn ? 'ACTIVADO' : 'DESACTIVADO'}`,
          icon: '🛡️',
          intro: turnOn ? 'Expulsaré a quien envíe enlaces de otros grupos' : 'Ya se permiten enlaces de otros grupos',
          fields: [['Responsable', tag(sender), '👮']],
          outro: turnOn ? 'ADMINS Y OWNER SE SALVAN' : 'CUIDADO CON EL SPAM'
        }),
        { mentions: [sender] }
      )
    }

    await reply(
      card({
        title: 'ANTILINK',
        icon: '🛡️',
        intro: `Estado actual: ${active ? 'activado' : 'desactivado'}`,
        fields: [['Usa', `${p}antilink on  /  ${p}antilink off`, '💡']],
        outro: 'SOLO ADMINS'
      })
    )
  }
}
