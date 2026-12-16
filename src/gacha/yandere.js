// SOLO OWNER. Agrega personajes desde un link de Danbooru (post, búsqueda, pool o wiki de una serie).
//   .yandere <link> [máximo de posts]
// Si el personaje ya existe, solo le suma las fotos que le falten a su galería.
import { card, t, usage } from '../../core/style.js'
import { Waifu } from '../../core/database.js'
import { addByLink, MAX_POSTS_DEFAULT } from '../../core/danbooru.js'
import { fmt } from '../../core/utils.js'
import { findRarity } from '../../core/rarity.js'

let busy = false

export default {
  name: 'yandere',
  aliases: ['danbooru'],
  description: 'Agrega personajes desde un link de Danbooru',
  owner: true,
  hidden: true,
  async run({ args, reply, usedPrefix: p }) {
    const [link, maxText] = args
    if (!link) {
      return reply(
        usage(
          'YANDERE',
          `${p}yandere <link de danbooru.donmai.us> [máx. posts]`,
          `${p}yandere https://danbooru.donmai.us/wiki_pages/mahou_shoujo_madoka_magica 100000`
        )
      )
    }
    if (busy) return reply(card({ title: 'YANDERE', intro: 'Ya hay una carga en curso', outro: 'ESPERA A QUE TERMINE' }))

    const max = Math.max(1, parseInt(maxText, 10) || MAX_POSTS_DEFAULT)
    busy = true
    try {
      await reply(
        card({
          title: 'YANDERE',
          intro: 'Revisando los posts de Danbooru...',
          fields: [['Máximo', fmt(max), '📦']],
          outro: 'SI ES UNA SERIE GRANDE TARDA VARIOS MINUTOS'
        })
      )

      let r
      try {
        r = await addByLink(link, {
          max,
          onProgress: ({ seen, total, characters }) =>
            reply(
              card({
                title: 'YANDERE',
                intro: 'Sigo trabajando...',
                fields: [
                  ['Posts', `${fmt(seen)}${total ? ` de ${fmt(total)}` : ''}`, '🔎'],
                  ['Personajes', fmt(characters), '👤']
                ]
              })
            )
        })
      } catch (err) {
        return reply(card({ title: 'YANDERE', intro: 'No pude consultar el sitio', fields: [['Error', err.message, '⚠️']] }))
      }
      if (!r.ok) return reply(card({ title: 'YANDERE', intro: 'No se agregó nada', fields: [['Motivo', r.reason, '⚠️']] }))

      const lines = r.added.slice(0, 25).map(w => `${findRarity(w.rarity).emoji} ${t(w.name)} - ${t(w.source)}`)
      if (r.added.length > 25) lines.push(`☆ ${t(`y ${fmt(r.added.length - 25)} más...`)}`)

      await reply(
        card({
          title: 'YANDERE',
          intro: '¡Importación terminada!',
          fields: [
            ['Nuevos', fmt(r.added.length), '✅'],
            ['Ya existían', fmt(r.updated.length), '🔁'],
            ['Fotos agregadas', fmt(r.newPhotos), '🖼️'],
            ...(r.seen ? [['Posts revisados', `${fmt(r.seen)}${r.total ? ` de ${fmt(r.total)}` : ''}`, '🔎']] : []),
            ['Total en base', fmt(await Waifu.countDocuments()), '🗂️'],
            ...(r.incomplete ? [['Aviso', `Se detuvo antes de terminar: ${r.incomplete}. Usa el comando otra vez para continuar`, '⚠️']] : [])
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
