import { card } from '../../core/style.js'
import { getTarget, tag } from '../../core/utils.js'
import { getUser } from '../../core/database.js'
import { nivelDe, xpDeNivel } from '../../core/xp.js'

export default {
  name: 'nivel',
  aliases: ['lvl', 'xp', 'level'],
  description: 'Ver tu nivel y XP',
  async run({ msg, sender, user, reply }) {
    const target = getTarget(msg) || sender
    const u = target === sender ? user : await getUser(target)
    const xp = u.xp || 0
    const nivel = nivelDe(xp)
    const base = xpDeNivel(nivel)
    const meta = xpDeNivel(nivel + 1)
    const llenos = Math.floor(((xp - base) / (meta - base)) * 10)
    await reply(
      card({
        title: 'NIVEL',
        icon: '⭐',
        fields: [['Usuario', tag(target), '👤'], ['Nivel', String(nivel), '⭐'], ['XP total', String(xp), '✨']],
        lines: [`${'▰'.repeat(llenos)}${'▱'.repeat(10 - llenos)} ${xp - base}/${meta - base}`]
      }),
      { mentions: [target] }
    )
  }
}
