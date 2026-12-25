import { card } from '../../core/style.js'
import { config } from '../../core/config.js'
import { fmt, fetchBuffer, getTarget, tag, fmtDate, nowInTz } from '../../core/utils.js'
import { getUser, Pfp, Waifu } from '../../core/database.js'
import { nivelDe } from '../../core/xp.js'

// Días que faltan para el próximo cumpleaños ('DD/MM')
function birthdayInfo(bday) {
  const [d, m] = bday.split('/').map(Number)
  const now = nowInTz(config.timezone)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let next = new Date(today.getFullYear(), m - 1, d)
  if (next < today) next = new Date(today.getFullYear() + 1, m - 1, d)
  const days = Math.round((next - today) / 86_400_000)
  return days === 0 ? `${bday} (¡HOY! 🎉)` : `${bday} (faltan ${days} días)`
}

export default {
  name: 'perfil',
  aliases: ['profile', 'pf', 'miperfil', 'yo'],
  description: 'Ver tu perfil (o el de otra persona)',
  async run({ sock, msg, sender, user, reply }) {
    const target = getTarget(msg) || sender
    const u = target === sender ? user : await getUser(target)

    const [chars, custom] = await Promise.all([Waifu.countDocuments({ owner: target }), Pfp.findOne({ jid: target })])

    const fields = [['Usuario', tag(target), '👤']]
    if (u.name) fields.push(['Nombre', u.name, '✨'])
    fields.push(['Nivel', `${nivelDe(u.xp)} (${u.xp || 0} XP)`, '⭐'])
    fields.push(['Bio', u.bio || 'Sin bio', '📝'])
    if (u.birthday) fields.push(['Cumple', birthdayInfo(u.birthday), '🎂'])
    fields.push(
      ['Estado', u.marriedTo ? `Casado/a con ${tag(u.marriedTo)}` : 'Soltero/a', u.marriedTo ? '💍' : '🕊️']
    )
    if (u.marriedTo && u.marriedAt) fields.push(['Casados desde', fmtDate(u.marriedAt, config.timezone), '💒'])
    fields.push(
      ['Cuenta creada', u.createdAt ? fmtDate(u.createdAt, config.timezone) : 'Desconocido', '📅'],
      ['En mano', `${fmt(u.coins || 0)} ${config.currency}`, '👛'],
      ['En banco', `${fmt(u.bank || 0)} ${config.currency}`, '🏦'],
      ['Personajes', String(chars), '💖']
    )

    const caption = card({
      title: 'PERFIL',
      icon: '🌟',
      intro: target === sender ? 'Este es tu perfil' : `Perfil de ${tag(target)}`,
      fields,
      outro: 'KEKE BOT TE QUIERE'
    })
    const mentions = [target, u.marriedTo].filter(Boolean)

    // 1) Foto/gif/video propio (.setpfp)
    if (custom?.data) {
      const data = Buffer.from(custom.data)
      if (custom.video) return reply({ video: data, mimetype: custom.mime || 'video/mp4', gifPlayback: !!custom.gif, caption }, { mentions })
      return reply({ image: data, caption }, { mentions })
    }

    // 2) Foto de WhatsApp
    try {
      const url = await sock.profilePictureUrl(target, 'image')
      if (url) return await reply({ image: await fetchBuffer(url), caption }, { mentions })
    } catch {
      // sin foto o privada
    }

    // 3) Solo texto
    await reply(caption, { mentions })
  }
}
