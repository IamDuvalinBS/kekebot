import { card, usage } from '../../core/style.js'
import { getTarget, tag, isOwner as esOwner, isBotJid } from '../../core/utils.js'
import { registry } from '../../core/loader.js'
import { Ban, refreshBans, findFunado, resolveIds } from '../../core/bans.js'

// Estos no se pueden banear (si no, no habría forma de deshacerlo)
const PROTEGIDOS = ['banear', 'desbanear', 'funar', 'desfunar', 'listfunar', 'menuowner']

const aviso = (title, intro) => card({ title, icon: '🔨', intro })

// Acepta .funar, funar o un alias
function buscar(arg = '') {
  const n = arg.toLowerCase().replace(/^[.!#/$]/, '')
  return { n, cmd: registry.commands.get(n) }
}

// Mención, mensaje respondido o número (puede llevar + y espacios)
function objetivo(msg, args) {
  const t = getTarget(msg)
  if (t) return t
  const d = args.join('').replace(/\D/g, '')
  return d.length >= 8 && d.length <= 15 ? `${d}@s.whatsapp.net` : null
}

export default [
  {
    name: 'banear',
    description: 'Bloquea un comando para todos',
    owner: true,
    async run({ args, sender, reply, usedPrefix: p }) {
      const { cmd } = buscar(args[0])
      if (!args[0]) return reply(usage('BANEAR', `${p}banear <comando>`, `${p}banear .rob`))
      if (!cmd) return reply(aviso('BANEAR', 'Ese comando no existe'))
      if (PROTEGIDOS.includes(cmd.name)) return reply(aviso('BANEAR', 'Ese comando no se puede banear'))
      await Ban.updateOne({ type: 'cmd', key: cmd.name }, { $set: { by: sender } }, { upsert: true })
      refreshBans()
      await reply(aviso('BANEAR', `El comando ${p}${cmd.name} quedó baneado`))
    }
  },
  {
    name: 'desbanear',
    description: 'Desbloquea un comando',
    owner: true,
    async run({ args, reply, usedPrefix: p }) {
      if (!args[0]) return reply(usage('DESBANEAR', `${p}desbanear <comando>`, `${p}desbanear .rob`))
      const { n, cmd } = buscar(args[0])
      const key = cmd?.name || n
      const { deletedCount } = await Ban.deleteOne({ type: 'cmd', key })
      refreshBans()
      await reply(aviso('DESBANEAR', deletedCount ? `El comando ${p}${key} ya se puede usar` : 'Ese comando no estaba baneado'))
    }
  },
  {
    name: 'funar',
    description: 'Bloquea a una persona del bot',
    owner: true,
    async run({ sock, msg, from, args, sender, reply, usedPrefix: p }) {
      const target = objetivo(msg, args)
      if (!target) return reply(usage('FUNAR', `${p}funar @usuario | número`, `${p}funar 573001234567`))
      const ids = await resolveIds(sock, from, target)
      if (ids.some(esOwner)) return reply(aviso('FUNAR', 'No puedes funar a un owner'))
      if (ids.some(i => isBotJid(sock, i))) return reply(aviso('FUNAR', 'No puedes funar al bot'))
      const previo = await findFunado(ids)
      await Ban.updateOne(
        { type: 'user', key: previo?.key || target },
        { $set: { by: sender }, $addToSet: { ids: { $each: ids } } },
        { upsert: true }
      )
      refreshBans()
      await reply(aviso('FUNAR', `${tag(target)} quedó funado, ya no puede usar el bot`), { mentions: [target] })
    }
  },
  {
    name: 'desfunar',
    description: 'Permite que alguien vuelva a usar el bot',
    owner: true,
    async run({ sock, msg, from, args, reply, usedPrefix: p }) {
      const target = objetivo(msg, args)
      if (!target) return reply(usage('DESFUNAR', `${p}desfunar @usuario | número`, `${p}desfunar 573001234567`))
      refreshBans()
      const previo = await findFunado(await resolveIds(sock, from, target))
      if (!previo) return reply(aviso('DESFUNAR', 'Esa persona no está funada'))
      await Ban.deleteOne({ type: 'user', key: previo.key })
      refreshBans()
      await reply(aviso('DESFUNAR', `${tag(target)} ya puede usar el bot`), { mentions: [target] })
    }
  },
  {
    name: 'listfunar',
    description: 'Lista de funados',
    owner: true,
    async run({ reply }) {
      const list = await Ban.find({ type: 'user' }).lean()
      if (!list.length) return reply(aviso('FUNADOS', 'No hay nadie funado'))
      await reply(
        card({ title: 'FUNADOS', icon: '🔨', lines: list.map((b, i) => `${i + 1}. ${tag(b.key)}`) }),
        { mentions: list.map(b => b.key) }
      )
    }
  }
]
