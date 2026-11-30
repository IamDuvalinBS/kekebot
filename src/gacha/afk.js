import { card, money } from '../../core/style.js'
import { formatTime, tag, norm } from '../../core/utils.js'
import { User } from '../../core/database.js'

const PER_MINUTE = 5 // Kekecoins por minuto AFK
const MAX_MINUTES = 24 * 60 // tope: se pagan máximo 24 h por vez (7,200)

// Lista de AFK en memoria (se carga una vez desde Mongo) para no consultar la base en cada mensaje
const afk = new Map() // jid -> { since, reason }
let loaded
const load = () =>
  (loaded ??= User.find({ 'afk.since': { $gt: 0 } }, 'jid afk')
    .lean()
    .then(list => list.forEach(u => afk.set(u.jid, { since: u.afk.since, reason: u.afk.reason })))
    .catch(() => {}))

export default {
  name: 'afk',
  aliases: ['ausente', 'away', 'brb'],
  description: 'Modo AFK: ganas 5 Kekecoins por minuto',

  // Cualquier mensaje tuyo te saca del AFK y te paga; y avisa si mencionan a alguien AFK
  async before({ msg, sender, cmd, reply }) {
    await load()

    const mine = afk.get(sender)
    if (mine && cmd?.name !== 'afk') {
      afk.delete(sender)
      const minutes = Math.min(Math.floor((Date.now() - mine.since) / 60_000), MAX_MINUTES)
      const reward = minutes * PER_MINUTE
      const done = await User.findOneAndUpdate(
        { jid: sender, 'afk.since': mine.since },
        { $inc: { coins: reward }, $set: { afk: { since: 0, reason: '' } } },
        { new: true }
      )
      if (done) {
        await reply(
          card({
            title: 'AFK',
            icon: '💤',
            intro: '¡Volviste del AFK!',
            fields: [
              ['Estuviste', formatTime(Date.now() - mine.since), '⏳'],
              ['Ganaste', money(reward, '+'), '🪙'],
              ['En mano', money(done.coins), '👛']
            ],
            outro: 'BIENVENIDO DE VUELTA'
          })
        )
      }
    }

    // Avisar si mencionan o responden a alguien que está AFK
    const ci = msg.message?.extendedTextMessage?.contextInfo
    const jids = [...new Set([...(ci?.mentionedJid || []), ci?.participant].filter(Boolean).map(norm))]
    const away = jids.filter(j => j !== sender && afk.has(j))
    if (away.length) {
      const lines = away.map(j => {
        const a = afk.get(j)
        return `${tag(j)} está AFK hace ${formatTime(Date.now() - a.since)} » ${a.reason}`
      })
      await reply(card({ title: 'AFK', icon: '💤', intro: 'No lo molestes, está ausente', lines }), { mentions: away })
    }
    return false
  },

  async run({ args, sender, reply }) {
    await load()
    const reason = args.join(' ').slice(0, 100) || 'Sin motivo'
    const prev = afk.get(sender)

    if (prev) {
      afk.set(sender, { since: prev.since, reason })
      await User.updateOne({ jid: sender }, { $set: { 'afk.reason': reason } })
      return reply(card({ title: 'AFK', icon: '💤', intro: 'Actualicé tu motivo', fields: [['Motivo', reason, '📝']], outro: 'SIGUES EN AFK' }))
    }

    const since = Date.now()
    afk.set(sender, { since, reason })
    await User.updateOne({ jid: sender }, { $set: { afk: { since, reason } } })
    await reply(
      card({
        title: 'AFK',
        icon: '💤',
        intro: 'Ahora estás AFK',
        fields: [
          ['Motivo', reason, '📝'],
          ['Ganas', `${PER_MINUTE} Kekecoins por minuto`, '🪙'],
          ['Máximo', `${MAX_MINUTES / 60} h por vez`, '⏳']
        ],
        outro: 'ESCRIBE ALGO PARA VOLVER'
      })
    )
  }
}
