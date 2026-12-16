// SOLO OWNER. Elige animes al azar de Danbooru y agrega TODOS sus personajes (con galería de fotos).
//   .yanderandom          → 6 animes
//   .yanderandom 10       → 10 animes (máx. 10)
//   .yanderandom <serie>  → una serie específica (tag de Danbooru, ej: mahou_shoujo_madoka_magica)
import { card, t } from '../../core/style.js'
import { Waifu } from '../../core/database.js'
import { addRandomAnimes, addSeries } from '../../core/danbooru.js'
import { fmt } from '../../core/utils.js'

const DEFAULT = 6
const MAX = 10
let busy = false

const pretty = s => s.replace(/_/g, ' ')

export default {
  name: 'yanderandom',
  aliases: ['danrandom', 'yr'],
  description: 'Agrega animes completos a la base',
  owner: true,
  hidden: true,
  async run({ args, reply }) {
    if (busy) return reply(card({ title: 'YANDERANDOM', intro: 'Ya hay una carga en curso', outro: 'ESPERA A QUE TERMINE' }))

    const arg = args[0]
    const specific = arg && !/^\d+$/.test(arg) ? arg.toLowerCase().replace(/\s+/g, '_') : null
    const amount = Math.min(MAX, Math.max(1, parseInt(arg, 10) || DEFAULT))

    busy = true
    try {
      await reply(
        card({
          title: 'YANDERANDOM',
          intro: 'Descargando todos los personajes...',
          fields: [[specific ? 'Serie' : 'Animes', specific ? pretty(specific) : String(amount), '📦']],
          outro: 'ESTO TARDA VARIOS MINUTOS'
        })
      )

      const perSeries = async (series, r) => {
        const why = !r.added.length ? Object.entries(r.rejections || {}).sort((a, b) => b[1] - a[1])[0] : null
        await reply(
          card({
            title: 'YANDERANDOM',
            intro: pretty(series),
            fields: [
              ['Nuevos', fmt(r.added.length), '✅'],
              ['Fotos', fmt(r.newPhotos || 0), '🖼️'],
              ...(why ? [['Motivo', `${why[0]} (${why[1]})`, '⚠️']] : [])
            ]
          })
        )
      }

      let summary
      try {
        if (specific) {
          const r = await addSeries(specific)
          summary = [{ series: specific, ...r }]
          await perSeries(specific, r)
        } else {
          summary = await addRandomAnimes(amount, perSeries)
        }
      } catch (err) {
        return reply(card({ title: 'YANDERANDOM', intro: 'Error consultando las fuentes', fields: [['Error', err.message, '⚠️']] }))
      }

      const total = summary.reduce((n, s) => n + s.added.length, 0)
      const photos = summary.reduce((n, s) => n + (s.newPhotos || 0), 0)
      const lines = summary.map(s => `☆ ${t(pretty(s.series))} - ${s.added.length}`)
      if (!summary.length) lines.push(t('No se encontró ningún anime en esta tanda'))

      await reply(
        card({
          title: 'YANDERANDOM',
          intro: '¡Importación terminada!',
          fields: [
            ['Guardados', fmt(total), '✅'],
            ['Fotos', fmt(photos), '🖼️'],
            ['Total en base', fmt(await Waifu.countDocuments()), '🗂️']
          ],
          lines,
          outro: 'LISTO PARA USAR .RW'
        })
      )
    } finally {
      busy = false
    }
  }
}
