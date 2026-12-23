import { card, usage, money } from '../../core/style.js'
import { parseAmount, getTarget, getGroup, findParticipant, idsOf, isBotJid, tag } from '../../core/utils.js'
import { User, getUser, takeCoins, addCoins } from '../../core/database.js'

const aviso = (intro, fields) => card({ title: 'PAGAR', icon: '💸', intro, fields })

export default {
  name: 'pay',
  aliases: ['pagar', 'transferir', 'dar'],
  description: 'Envía Kekecoins de tu mano a otra persona',
  async run({ sock, msg, from, sender, isGroup, user, args, reply, usedPrefix: p }) {
    const uso = () => reply(usage('PAGAR', `${p}pay @usuario <cantidad | all>`, `${p}pay @usuario 5000  (o responde su mensaje: ${p}pay 5000)`))

    // Con mención o respuesta: la cantidad es el argumento que no es mención.
    // Sin ellas: .pay <número con código de país, sin espacios> <cantidad>
    let target = getTarget(msg)
    let raw
    if (target) {
      raw = args.find(a => !a.startsWith('@'))
    } else {
      target = getTarget(msg, args.slice(0, 1))
      raw = args[1]
    }
    const amount = parseAmount(raw, user.coins)
    if (!target || !raw || !Number.isFinite(amount)) return uso()
    if (amount <= 0) return reply(aviso('La cantidad debe ser mayor que 0'))

    // La misma persona puede figurar como número o como @lid
    let ids = [target]
    if (isGroup) {
      const part = findParticipant(await getGroup(sock, from), target)
      if (part) ids = [...new Set([target, ...idsOf(part)])]
    }
    if (ids.includes(sender)) return reply(aviso('No puedes pagarte a ti mismo'))
    if (ids.some(id => isBotJid(sock, id))) return reply(aviso('No puedes pagarle al bot'))

    let receiver = await User.findOne({ jid: { $in: ids } })
    if (!receiver) {
      // Un número escrito a mano que no existe podría ser un error: no se le envía
      const ci = msg.message?.extendedTextMessage?.contextInfo
      if (!ci?.mentionedJid?.length && !ci?.participant) {
        return reply(aviso('Ese usuario aún no usa el bot. Menciónalo o responde su mensaje'))
      }
      receiver = await getUser(target)
    }

    const after = await takeCoins(sender, amount)
    if (!after) return reply(aviso('No tienes tanto en mano', [['En mano', money(user.coins), '👛']]))

    try {
      if (!(await addCoins(receiver.jid, amount))) throw new Error('No se pudo abonar el pago')
    } catch (err) {
      await addCoins(sender, amount) // devuelve el dinero
      throw err
    }

    await reply(
      card({
        title: 'PAGAR',
        icon: '💸',
        intro: '¡Pago enviado!',
        fields: [
          ['Para', tag(target), '👤'],
          ['Enviaste', money(amount), '📤'],
          ['Te queda en mano', money(after.coins), '👛']
        ]
      }),
      { mentions: [target] }
    )
  }
}
