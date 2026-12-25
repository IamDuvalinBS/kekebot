// Premium de KekeBot: se gana en la página juntando 3 sellos (3 días distintos) y dura 10 días.
import { card, usage, denied } from '../../core/style.js'
import { fmtDate } from '../../core/utils.js'
import { estadoPremium, vincularNumero, avisoPremium } from '../../core/web.js'

const vincular = {
  name: 'vincular',
  aliases: ['webvin'],
  description: 'Vincula tu WhatsApp con la página',
  async run({ reply, args, phone, config, usedPrefix: p }) {
    const code = (args[0] || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (!code) return reply(usage('VINCULAR', `${p}vincular CÓDIGO`, `Genera el código en la página › Perfil › Mi WhatsApp`))
    if (!phone) return reply(denied('No puedo ver tu número. Escríbeme por privado'))
    const r = await vincularNumero(phone, code)
    if (!r.ok) return reply(denied(r.error))
    const est = await estadoPremium(phone, true)
    await reply(card({
      title: 'VINCULADO',
      icon: '🔗',
      intro: r.nombre ? `Cuenta: ${r.nombre}` : 'Tu número quedó vinculado',
      fields: [['Premium', est.premium ? `hasta ${fmtDate(est.hasta, config.timezone)}` : 'no activo', '👑']]
    }))
  }
}

const premium = {
  name: 'premium',
  aliases: ['vip'],
  description: 'Ver tu premium',
  async run({ reply, phone, isOwner, config, usedPrefix: p }) {
    if (isOwner) return reply(card({ title: 'PREMIUM', icon: '👑', intro: 'Owner: premium permanente' }))
    const est = await estadoPremium(phone, true)
    if (!est.premium) return reply(denied(avisoPremium(est, p)))
    await reply(card({ title: 'PREMIUM', icon: '👑', fields: [['Activo hasta', fmtDate(est.hasta, config.timezone), '📅']] }))
  }
}

export default [vincular, premium]
