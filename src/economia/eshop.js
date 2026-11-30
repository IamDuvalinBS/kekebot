import { card, money, t, v } from '../../core/style.js'
import { SHOP, findItem, itemLevel } from '../../core/economy.js'
import { User } from '../../core/database.js'

const BUY = ['comprar', 'buy']
const UP = ['mejorar', 'up', 'upgrade']
const MAX_QTY = 10
const base = { title: 'ESHOP', icon: '🛍️' }

export default {
  name: 'eshop',
  aliases: ['shop', 'tienda', 'store'],
  description: 'Tienda: .eshop comprar / mejorar',
  async run({ args, user, sender, reply, config }) {
    const [sub, ...rest] = args
    const p = config.prefix

    // ───── Listado ─────
    if (!sub) {
      const lines = []
      for (const item of Object.values(SHOP)) {
        lines.push(`${item.emoji} ${t(item.name)}`)
        lines.push(`☆ ${t('Precio')} » ${v(money(item.price))} 🪙`)
        if (item.kind === 'consumable') {
          lines.push(`☆ ${t('Sirve para')} » ${v(item.desc)}`)
          lines.push(`☆ ${t('Tienes')} » ${v(String(user[item.field] || 0))}`)
        } else {
          const lvl = itemLevel(user, item.id)
          lines.push(`☆ ${t('Bufo')} » ${v(`+${item.buffPerLevel * 100}% por nivel (máx. ${item.maxLevel})`)}`)
          lines.push(`☆ ${t('Tu nivel')} » ${v(lvl ? `${lvl}/${item.maxLevel}` : 'No la tienes')}`)
          if (lvl && lvl < item.maxLevel) lines.push(`☆ ${t('Mejora')} » ${v(money(item.upgradeCost(lvl)))} 🪙`)
        }
        lines.push('')
      }
      lines.push(`${t('Comprar')} » ${v(`${p}eshop comprar aura`)}`)
      lines.push(`${t('Anillo')} » ${v(`${p}eshop comprar keke`)}`)
      lines.push(`${t('Mejorar')} » ${v(`${p}eshop mejorar aura`)}`)
      return reply(card({ ...base, intro: 'Bienvenido a la tienda', lines, outro: 'INVIERTE CON SABIDURÍA' }))
    }

    // cantidad opcional al final (solo consumibles): .eshop comprar keke 2
    let qty = 1
    if (rest.length > 1 && /^\d+$/.test(rest[rest.length - 1])) qty = Math.min(MAX_QTY, Math.max(1, parseInt(rest.pop())))

    const item = findItem(rest.join(' '))
    if (!item) {
      return reply(card({ ...base, intro: 'No encontré ese objeto', fields: [['Ejemplo', `${p}eshop comprar aura`, '💡']] }))
    }

    // ───── Consumibles (Keke Anillo) ─────
    if (item.kind === 'consumable') {
      if (!BUY.includes(sub)) {
        return reply(card({ ...base, intro: `${item.name} no se puede mejorar`, fields: [['Cómpralo', `${p}eshop comprar ${item.id}`, '💡']] }))
      }
      const cost = item.price * qty
      const after = await User.findOneAndUpdate(
        { jid: sender, coins: { $gte: cost } },
        { $inc: { coins: -cost, [item.field]: qty } },
        { new: true }
      )
      if (!after) {
        return reply(card({ ...base, intro: 'No te alcanza (el banco no cuenta, retira primero)', fields: [['Te faltan', money(cost - user.coins), '😿']] }))
      }
      return reply(
        card({
          ...base,
          intro: `¡Compraste ${qty > 1 ? `${qty}x ` : ''}${item.name}!`,
          fields: [
            ['Costo', money(cost, '-'), '🪙'],
            ['Tienes', String(after[item.field]), item.emoji],
            ['Úsalo en', `${p}marry @usuario`, '💕']
          ],
          outro: 'QUE SEA PARA SIEMPRE'
        })
      )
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
