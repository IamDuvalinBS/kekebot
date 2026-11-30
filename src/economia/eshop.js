import { card, money, t, v } from '../../core/style.js'
import { SHOP, findItem, itemLevel } from '../../core/economy.js'

const BUY = ['comprar', 'buy']
const UP = ['mejorar', 'up', 'upgrade']
const base = { title: 'ESHOP', icon: '🛍️' }

export default {
  name: 'eshop',
  aliases: ['shop', 'tienda'],
  description: 'Tienda: .eshop comprar / mejorar',
  async run({ args, user, reply, config }) {
    const [sub, ...rest] = args
    const p = config.prefix

    // ───── Listado ─────
    if (!sub) {
      const lines = []
      for (const item of Object.values(SHOP)) {
        const lvl = itemLevel(user, item.id)
        lines.push(`${item.emoji} ${t(item.name)}`)
        lines.push(`☆ ${t('Precio')} » ${v(money(item.price))} 🪙`)
        lines.push(`☆ ${t('Bufo')} » ${v(`+${item.buffPerLevel * 100}% por nivel (máx. ${item.maxLevel})`)}`)
        lines.push(`☆ ${t('Tu nivel')} » ${v(lvl ? `${lvl}/${item.maxLevel}` : 'No la tienes')}`)
        if (lvl && lvl < item.maxLevel) lines.push(`☆ ${t('Mejora')} » ${v(money(item.upgradeCost(lvl)))} 🪙`)
        lines.push('')
      }
      lines.push(`${t('Comprar')} » ${v(`${p}eshop comprar aura`)}`)
      lines.push(`${t('Mejorar')} » ${v(`${p}eshop mejorar aura`)}`)
      return reply(card({ ...base, intro: 'Bienvenido a la tienda', lines, outro: 'INVIERTE CON SABIDURÍA' }))
    }

    const item = findItem(rest.join(' '))
    if (!item) {
      return reply(card({ ...base, intro: 'No encontré ese objeto', fields: [['Ejemplo', `${p}eshop comprar aura`, '💡']] }))
    }
    const lvl = itemLevel(user, item.id)

    // ───── Comprar ─────
    if (BUY.includes(sub)) {
      if (lvl > 0) {
        return reply(card({ ...base, intro: `Ya tienes ${item.name}`, fields: [['Mejórala', `${p}eshop mejorar ${item.id}`, '⬆️']] }))
      }
      if (user.coins < item.price) {
        return reply(card({ ...base, intro: 'No te alcanza', fields: [['Te faltan', money(item.price - user.coins), '😿']] }))
      }
      user.coins -= item.price
      user.items.set(item.id, 1)
      await user.save()
      return reply(
        card({
          ...base,
          intro: `¡Compraste ${item.name}!`,
          fields: [
            ['Costo', money(item.price, '-'), '🪙'],
            ['Nivel', `1/${item.maxLevel}`, item.emoji],
            ['Bufo', `+${item.buffPerLevel * 100}%`, '📈']
          ],
          outro: 'GRACIAS POR TU COMPRA'
        })
      )
    }

    // ───── Mejorar ─────
    if (UP.includes(sub)) {
      if (!lvl) {
        return reply(card({ ...base, intro: `Primero compra ${item.name}`, fields: [['Comando', `${p}eshop comprar ${item.id}`, '💡']] }))
      }
      if (lvl >= item.maxLevel) {
        return reply(card({ ...base, intro: `${item.name} ya está al máximo`, fields: [['Nivel', `${lvl}/${item.maxLevel}`, '🏆']] }))
      }
      const cost = item.upgradeCost(lvl)
      if (user.coins < cost) {
        return reply(card({ ...base, intro: 'No te alcanza', fields: [['Te faltan', money(cost - user.coins), '😿']] }))
      }
      user.coins -= cost
      user.items.set(item.id, lvl + 1)
      await user.save()
      return reply(
        card({
          ...base,
          intro: `¡Mejoraste ${item.name}!`,
          fields: [
            ['Costo', money(cost, '-'), '🪙'],
            ['Nivel', `${lvl + 1}/${item.maxLevel}`, item.emoji],
            ['Bufo', `+${Math.round((lvl + 1) * item.buffPerLevel * 100)}%`, '📈']
          ],
          outro: 'CADA VEZ MÁS PODEROSO'
        })
      )
    }

    await reply(card({ ...base, intro: 'Usa comprar o mejorar', fields: [['Ejemplo', `${p}eshop comprar aura`, '💡']] }))
  }
}
