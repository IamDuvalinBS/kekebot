import { registry } from '../../core/loader.js'
import { config } from '../../core/config.js'
import { t, v, LINE, BOX_TOP, BOX_BOTTOM, SEPARATORS, STARS } from '../../core/style.js'
import { fmt } from '../../core/utils.js'
import { estadoPremium } from '../../core/web.js'
import { nivelDe } from '../../core/xp.js'
import { enviarMenuConBotones, enviarProducto } from '../../core/producto.js'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Foto del menú: photo/menu.jpg (reemplázala por otra imagen cuando quieras)
const RUTA_FOTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../photo/menu.jpg')
let fotoMenu
const leerFoto = () => {
  if (fotoMenu !== undefined) return fotoMenu
  try {
    fotoMenu = fs.existsSync(RUTA_FOTO) ? fs.readFileSync(RUTA_FOTO) : null
  } catch {
    fotoMenu = null
  }
  return fotoMenu
}

// Orden y título de cada categoría (nombre de carpeta en /src). Las nuevas se agregan solas.
const CATEGORIES = {
  bot: 'MENU',
  diversion: 'DIVERSIÓN',
  juegos: 'JUEGOS',
  casino: 'CASINO',
  economia: 'ECONOMÍA',
  perfil: 'PERFIL',
  random: 'RANDOM',
  gacha: 'GACHA',
  descargas: 'DESCARGAS 📥',
  nsfw: 'NSFW 🔞',
  premium: 'PREMIUM 👑',
  subbots: 'SUBBOTS 🤖',
  admin: 'ADMINISTRACIÓN 👮',
  musica: 'MUSICA'
}

export default {
  name: 'menu',
  aliases: ['help', 'ayuda', 'comandos', 'cmds', 'm'],
  description: 'Ver este menú',
  async run({ sock, from, msg, reply, number, sender, phone, isOwner, user }) {
    const esPremium = isOwner || (await estadoPremium(phone)).premium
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
      `⁺₊✧ ${t('Estado')} : ${v(esPremium ? 'Premium' : 'Gratis')} ${esPremium ? '👑' : ''}`.trimEnd(),
      `⁺₊✧ ${t('Nivel')} : ${v(nivelDe(user.xp))} ⭐`,
      `⁺₊✧ ${t('Usuario')} : ${v('@' + number)}`,
      `⁺₊✧ ${t('En mano')} : ${v(fmt(user.coins))} ${config.currencyEmoji}`,
      `⁺₊✧ ${t('En banco')} : ${v(fmt(user.bank || 0))} 🏦`,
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
        out.push(`➜ ${t(names)} - ${c.description}${c.admin ? ' (Admin)' : ''}`)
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

    const texto = out.join('\n')
    const foto = leerFoto()
    const mentions = [sender]

    // 1) Tarjeta con foto + botones de redes (como el menú de Maxi)
    if (await enviarMenuConBotones(sock, from, { texto, foto, footer: config.botName, mentions, quoted: msg })) return

    // 2) Tarjeta con foto sin botones (como el kiss)
    if (foto) {
      const titulo = `${config.botName.toUpperCase()}\n${config.signature}`
      if (await enviarProducto(sock, from, { imagen: foto, titulo, descripcion: config.signature, texto, mentions, quoted: msg })) return
    }

    // 3) Texto simple
    await reply(texto, { mentions })
  }
}
