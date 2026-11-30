import { registry } from '../../core/loader.js'
import { config } from '../../core/config.js'
import { t, v, LINE, BOX_TOP, BOX_BOTTOM, SEPARATORS, STARS } from '../../core/style.js'
import { fmt } from '../../core/utils.js'

// Orden y título de cada categoría (nombre de carpeta en /src). Las nuevas se agregan solas.
const CATEGORIES = {
  bot: 'MENU',
  diversion: 'DIVERSIÓN',
  juegos: 'JUEGOS',
  economia: 'ECONOMÍA',
  random: 'RANDOM',
  musica: 'MUSICA'
}

export default {
  name: 'menu',
  aliases: ['help', 'ayuda'],
  description: 'Ver este menú',
  async run({ reply, number, sender, user }) {
    const groups = {}
    for (const p of registry.plugins) {
      if (p.hidden) continue
      ;(groups[p.category] ||= []).push(p)
    }

    const order = [
      ...Object.keys(CATEGORIES).filter(c => groups[c]),
      ...Object.keys(groups).filter(c => !CATEGORIES[c]).sort()
    ]

    const out = [
      t('HOLA'),
      t(`BIENVENIDO A ${config.botName.toUpperCase()}`),
      '★',
      `${t('YO SOY KEKE, TU BOT FAVORITO')} `,
      '',
      BOX_TOP,
      `${t('INFO DEL BOT')}✨`,
      `⁺₊✧ ${t('Nombre')} : ${v(config.botName)}`,
      `⁺₊✧ ${t('Estado')} : ${v(user.premium ? 'Premium' : 'Gratis')} ${user.premium ? '👑' : ''}`.trimEnd(),
      `⁺₊✧ ${t('Usuario')} : ${v('@' + number)}`,
      `⁺₊✧ ${t(config.currency)} : ${v(fmt(user.coins))} ${config.currencyEmoji}`,
      `⁺₊✧ ${t('Versión')} : ${v(config.version)}`,
      BOX_BOTTOM,
      '',
      '',
      t('ESTA ES LA LISTA DE COMANDOS'),
      '',
      STARS,
      '',
      ''
    ]

    for (const cat of order) {
      const cmds = groups[cat].sort((a, b) => a.name.localeCompare(b.name))
      out.push(LINE, '', t(CATEGORIES[cat] || cat.toUpperCase()))
      cmds.forEach((c, i) => {
        const names = [c.name, c.aliases?.[0]].filter(Boolean).map(n => config.prefix + n).join(' / ')
        out.push(`➜ ${t(names)} - ${c.description}`)
        if (i < cmds.length - 1) out.push(SEPARATORS[i % 2])
      })
      out.push('')
    }

    out.push(
      LINE,
      '',
      t(`GRACIAS POR USAR ${config.botName.toUpperCase()}`),
      t('CREADO CON AMOR POR TEAM KEKE')
    )

    await reply(out.join('\n'), { mentions: [sender] })
  }
}
