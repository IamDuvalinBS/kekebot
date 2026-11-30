import { card, usage } from '../../core/style.js'
import { User } from '../../core/database.js'

const MONTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] // febrero con 29 (bisiesto)

export default {
  name: 'cumple',
  aliases: ['setcumple', 'cumpleaños', 'birthday', 'setbirthday', 'cumpleanos'],
  description: 'Guarda tu cumpleaños (DD/MM)',
  async run({ args, sender, user, reply, usedPrefix: p }) {
    const raw = (args[0] || '').trim()

    if (!raw) {
      return reply(
        user.birthday
          ? card({ title: 'CUMPLE', icon: '🎂', intro: 'Tu cumpleaños guardado', fields: [['Fecha', user.birthday, '🎂']], outro: `CAMBIA CON ${p.toUpperCase()}CUMPLE DD/MM` })
          : usage('CUMPLE', `${p}cumple DD/MM`, `${p}cumple 25/12`)
      )
    }

    if (['borrar', 'reset', 'quitar'].includes(raw.toLowerCase())) {
      await User.updateOne({ jid: sender }, { $set: { birthday: '' } })
      return reply(card({ title: 'CUMPLE', icon: '🎂', intro: 'Cumpleaños borrado' }))
    }

    const m = raw.match(/^(\d{1,2})[/\-.](\d{1,2})$/)
    const day = m ? Number(m[1]) : 0
    const month = m ? Number(m[2]) : 0
    if (!m || month < 1 || month > 12 || day < 1 || day > MONTHS[month - 1]) {
      return reply(usage('CUMPLE', `${p}cumple DD/MM`, `${p}cumple 25/12  (día/mes)`))
    }

    const value = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`
    await User.updateOne({ jid: sender }, { $set: { birthday: value } })
    await reply(card({ title: 'CUMPLE', icon: '🎂', intro: '¡Cumpleaños guardado!', fields: [['Fecha', value, '🎂']], outro: 'TE LLEGARÁN MUCHAS FELICIDADES' }))
  }
}
