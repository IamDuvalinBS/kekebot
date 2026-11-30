import { card, usage } from '../../core/style.js'
import { User } from '../../core/database.js'

const MAX = 120

export default {
  name: 'setbio',
  aliases: ['bio', 'setdesc', 'descripcion'],
  description: 'Cambia la bio de tu perfil',
  async run({ args, sender, reply, usedPrefix: p }) {
    const text = args.join(' ').trim()
    if (!text) return reply(usage('SETBIO', `${p}setbio <texto>`, `${p}setbio Amante de los gatos 🐱  (${p}setbio borrar)`))

    if (['borrar', 'reset', 'quitar'].includes(text.toLowerCase())) {
      await User.updateOne({ jid: sender }, { $set: { bio: '' } })
      return reply(card({ title: 'SETBIO', icon: '📝', intro: 'Bio borrada' }))
    }
    if (text.length > MAX) return reply(card({ title: 'SETBIO', icon: '📝', intro: `Máximo ${MAX} caracteres`, fields: [['Escribiste', String(text.length), '✍️']] }))

    await User.updateOne({ jid: sender }, { $set: { bio: text } })
    await reply(card({ title: 'SETBIO', icon: '📝', intro: '¡Bio actualizada!', fields: [['Bio', text, '✨']], outro: `MÍRALA CON ${p.toUpperCase()}PERFIL` }))
  }
}
