import { card } from '../../core/style.js'
import { config } from '../../core/config.js'
import { fmt, getMentioned } from '../../core/utils.js'
import { getUser } from '../../core/database.js'
import { SHOP, itemLevel, getBuff } from '../../core/economy.js'

export default {
  name: 'bal',
  aliases: ['banco'],
  description: 'Ver tu balance',
  async run({ msg, user, reply }) {
    const target = getMentioned(msg)[0]
    const u = target ? await getUser(target) : user
    const buff = getBuff(u)
    const aura = itemLevel(u, 'aura')

    const fields = [
      [config.currency, fmt(u.coins), '🪙'],
      ['Racha', `${u.streak} días`, '🔥']
    ]
    if (aura) fields.push([SHOP.aura.name, `Nivel ${aura}`, '🧥'], ['Bufo', `+${Math.round(buff * 100)}%`, '📈'])

    await reply(
      card({
        title: 'BANCO',
        icon: '🏦',
        intro: target ? `Balance de @${u.jid.split('@')[0]}` : 'Este es tu balance',
        fields,
        outro: 'CUIDA TUS KEKECOINS'
      }),
      { mentions: target ? [target] : [] }
    )
  }
}
