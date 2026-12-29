import { card } from '../../core/style.js'
import { config } from '../../core/config.js'
import { fmt, getTarget, isBotJid, norm, tag } from '../../core/utils.js'
import { getUser } from '../../core/database.js'
import { SHOP, itemLevel, getBuff } from '../../core/economy.js'

export default {
  name: 'bal',
  aliases: ['balance', 'banco', 'cartera', 'saldo', 'dinero', 'money'],
  description: 'Ver tu balance (o el de otra persona)',
  async run({ sock, msg, sender, user, reply }) {
    // Mención, mensaje respondido o tú mismo
    let target = getTarget(msg) || sender
    if (isBotJid(sock, target)) target = norm(sock.user.id)
    const own = target === sender
    const u = own ? user : await getUser(target)

    const hand = u.coins || 0
    const bank = u.bank || 0
    const buff = getBuff(u)
    const aura = itemLevel(u, 'aura')

    const fields = [['Usuario', tag(target), '👤']]
    if (u.name) fields.push(['Nombre', u.name, '✨'])
    fields.push(
      ['En mano', `${fmt(hand)} ${config.currency}`, '👛'],
      ['En banco', `${fmt(bank)} ${config.currency}`, '🏦'],
      ['Total', `${fmt(hand + bank)} ${config.currency}`, '🪙'],
      ['Racha', `${u.streak} días`, '🔥']
    )
    if (aura) fields.push([SHOP.aura.name, `Nivel ${aura}`, '🧥'], ['Bufo', `+${Math.round(buff * 100)}%`, '📈'])

    await reply(
      card({
        title: 'BALANCE',
        icon: '🏦',
        intro: own ? 'Este es tu balance' : `Balance de ${tag(target)}`,
        fields,
        outro: 'LO DEL BANCO NO SE PUEDE ROBAR'
      }),
      { mentions: [target] }
    )
  }
}
