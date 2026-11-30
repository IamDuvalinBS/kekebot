import { card, usage, t } from '../../core/style.js'
import { getChat, updateChat } from '../../core/database.js'

export default {
  name: 'unban',
  aliases: ['desbanear', 'perdonar', 'banlist'],
  description: 'Quita el ban a un número (sin número muestra la lista)',
  group: true,
  admin: true,
  async run({ args, from, command, reply, usedPrefix: p }) {
    const chat = await getChat(from)
    const banned = chat.banned || []
    const digits = (args[0] || '').replace(/\D/g, '')

    if (!digits || command === 'banlist') {
      const numbers = [...new Set(banned.map(j => j.split('@')[0]))]
      return reply(
        card({
          title: 'BANEADOS',
          icon: '🔒',
          intro: numbers.length ? 'Estos números están baneados' : 'Nadie está baneado',
          lines: numbers.map(n => `☆ ${t('+' + n)}`),
          outro: numbers.length ? `USA ${p.toUpperCase()}UNBAN <NÚMERO>` : 'TODO TRANQUILO'
        })
      )
    }

    const remove = banned.filter(j => j.split('@')[0] === digits)
    if (!remove.length) return reply(usage('UNBAN', `${p}unban <número>`, `${p}unban 521234567890`))
    await updateChat(from, { $pull: { banned: { $in: remove } } })
    await reply(card({ title: 'UNBAN', icon: '🔓', intro: `+${digits} ya puede volver`, outro: 'SEGUNDA OPORTUNIDAD' }))
  }
}
