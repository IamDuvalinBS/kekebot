import { card, usage, money } from '../../core/style.js'
import { parseAmount, getTarget, isBotJid, norm, tag } from '../../core/utils.js'
import { User, getUser, addCoins } from '../../core/database.js'
import { resolveIds } from '../../core/bans.js'

// Devuelve la persona mencionada/respondida y la cantidad
async function leer({ sock, msg, from, args }) {
  let target = getTarget(msg)
  // El número del bot puede llegar como @lid: se usa siempre la misma cuenta
  if (target && isBotJid(sock, target)) target = norm(sock.user.id)
  const raw = args.find(a => !a.startsWith('@'))
  if (!target || !raw) return null
  const own = target === norm(sock.user.id)
  const ids = own ? [target] : await resolveIds(sock, from, target)
  const found = await User.findOne({ jid: { $in: ids } })
  const user = found || (await getUser(target))
  const amount = parseAmount(raw, user.coins + (user.bank || 0)) // "all" = todo lo que tiene
  return { target, user, amount }
}

const valida = n => Number.isSafeInteger(n) && n > 0

export default [
  {
    name: 'addcoin',
    description: 'Agrega dinero a una persona',
    owner: true,
    async run(ctx) {
      const { reply, usedPrefix: p } = ctx
      const d = await leer(ctx)
      if (!d || !valida(d.amount) || /all|todo/i.test(ctx.text)) {
        return reply(usage('ADDCOIN', `${p}addcoin @usuario <cantidad>`, `${p}addcoin @usuario 5000`))
      }
      const after = await addCoins(d.user.jid, d.amount)
      await reply(
        card({ title: 'ADDCOIN', icon: '🪙', fields: [['Para', tag(d.target), '👤'], ['Agregado', money(d.amount), '📥'], ['En mano', money(after.coins), '👛']] }),
        { mentions: [d.target] }
      )
    }
  },
  {
    name: 'quitarcoin',
    description: 'Quita dinero (primero de la mano, luego del banco)',
    owner: true,
    async run(ctx) {
      const { reply, usedPrefix: p } = ctx
      const d = await leer(ctx)
      if (!d || !valida(d.amount)) {
        return reply(usage('QUITARCOIN', `${p}quitarcoin @usuario <cantidad | all>`, `${p}quitarcoin @usuario 5000`))
      }
      const coins = { $ifNull: ['$coins', 0] }
      const bank = { $ifNull: ['$bank', 0] }
      const before = await User.findOneAndUpdate(
        { jid: d.user.jid },
        [{ $set: {
          coins: { $max: [0, { $subtract: [coins, d.amount] }] },
          bank: { $max: [0, { $subtract: [bank, { $max: [0, { $subtract: [d.amount, coins] }] }] }] }
        } }],
        { new: false }
      )
      const total = before.coins + (before.bank || 0)
      const quitado = Math.min(d.amount, total)
      await reply(
        card({ title: 'QUITARCOIN', icon: '💸', fields: [['A', tag(d.target), '👤'], ['Quitado', money(quitado), '📤'], ['Le queda', money(total - quitado), '🪙']] }),
        { mentions: [d.target] }
      )
    }
  }
]
