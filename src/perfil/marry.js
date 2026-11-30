import { card, usage } from '../../core/style.js'
import { getTarget, isBotJid, tag } from '../../core/utils.js'
import { User, Proposal, getUser } from '../../core/database.js'
import { config } from '../../core/config.js'

const TTL = 2 * 60_000

export default {
  name: 'marry',
  aliases: ['casar', 'casarse', 'matrimonio', 'propose'],
  description: 'Pídele matrimonio a alguien (necesitas un Keke Anillo 💍)',

  // Respuesta SIN prefijo: "AceptarKeke" / "RechazarKeke"
  async before({ sender, from, body, reply }) {
    const word = body.toLowerCase().replace(/[^a-z]/g, '')
    if (word !== 'aceptarkeke' && word !== 'rechazarkeke') return false

    const prop = await Proposal.findOneAndDelete({ to: sender, chat: from, expiresAt: { $gt: new Date() } })
    if (!prop) return false

    const pair = [prop.from, sender]

    if (word === 'rechazarkeke') {
      await reply(
        card({ title: 'MARRY', icon: '💔', intro: `${tag(sender)} rechazó a ${tag(prop.from)}`, outro: 'ANIMO, HAY MÁS PECES EN EL MAR' }),
        { mentions: pair }
      )
      return true
    }

    // Aceptó: se gasta el anillo del que propuso y se casan los dos (si siguen libres)
    const now = new Date()
    const proposer = await User.findOneAndUpdate(
      { jid: prop.from, rings: { $gte: 1 }, marriedTo: null },
      { $inc: { rings: -1 }, $set: { marriedTo: sender, marriedAt: now } }
    )
    if (!proposer) {
      await reply(card({ title: 'MARRY', icon: '💔', intro: 'La propuesta ya no es válida (sin anillo o ya está casado)' }))
      return true
    }
    const me = await User.findOneAndUpdate({ jid: sender, marriedTo: null }, { $set: { marriedTo: prop.from, marriedAt: now } })
    if (!me) {
      // el que aceptó se casó en el ínterin: se devuelve el anillo
      await User.updateOne({ jid: prop.from }, { $inc: { rings: 1 }, $set: { marriedTo: null, marriedAt: null } })
      await reply(card({ title: 'MARRY', icon: '💔', intro: 'No se pudo completar la boda' }))
      return true
    }

    await reply(
      card({
        title: 'MARRY',
        icon: '💒',
        intro: `¡${tag(prop.from)} y ${tag(sender)} se casaron!`,
        fields: [['Anillo', 'Keke Anillo usado', '💍']],
        outro: 'QUE VIVAN LOS NOVIOS'
      }),
      { mentions: pair }
    )
    return true
  },

  async run({ sock, msg, from, sender, user, reply, usedPrefix: p }) {
    const target = getTarget(msg)
    if (!target) return reply(usage('MARRY', `${p}marry @usuario`, `${p}casar @usuario (o responde a su mensaje)`))
    if (target === sender) return reply(card({ title: 'MARRY', icon: '💍', intro: 'No puedes casarte contigo mismo' }))
    if (isBotJid(sock, target)) return reply(card({ title: 'MARRY', icon: '💍', intro: 'Soy un bot, no tengo corazón 😿' }))

    if (user.marriedTo) {
      return reply(
        card({ title: 'MARRY', icon: '💍', intro: `Ya estás casado con ${tag(user.marriedTo)}`, fields: [['Divorcio', `${p}divorce`, '💔']] }),
        { mentions: [user.marriedTo] }
      )
    }
    if ((user.rings || 0) < 1) {
      return reply(
        card({
          title: 'MARRY',
          icon: '💍',
          intro: 'Necesitas un Keke Anillo para proponer',
          fields: [['Cómpralo', `${p}eshop comprar keke`, '🛍️']],
          outro: 'SIN ANILLO NO HAY BODA'
        })
      )
    }

    const other = await getUser(target)
    if (other.marriedTo) {
      return reply(card({ title: 'MARRY', icon: '💍', intro: `${tag(target)} ya está casado/a`, outro: 'LLEGASTE TARDE' }), { mentions: [target] })
    }

    await Proposal.findOneAndUpdate({ from: sender }, { to: target, chat: from, expiresAt: new Date(Date.now() + TTL) }, { upsert: true })
    await reply(
      card({
        title: 'MARRY',
        icon: '💍',
        intro: `${tag(sender)} le pidió matrimonio a ${tag(target)}`,
        fields: [
          ['Aceptar', 'AceptarKeke', '💚'],
          ['Rechazar', 'RechazarKeke', '💔'],
          ['Tiempo', `${TTL / 60_000} minutos`, '⏳']
        ],
        outro: `${tag(target).toUpperCase()}, ESCRIBE LA RESPUESTA (SIN PREFIJO)`
      }),
      { mentions: [sender, target] }
    )
  }
}
