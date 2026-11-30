// SOLO OWNER. Importa personajes de Danbooru (únicamente rating:g = general) a MongoDB.
//   .yanderandom               → 10 personajes populares al azar
//   .yanderandom 30            → 30 personajes (máx. 50)
//   .yanderandom hatsune_miku  → un personaje específico (tag de Danbooru)
import { card, t } from '../../core/style.js'
import { Waifu } from '../../core/database.js'
import { RARITIES } from '../../core/rarity.js'
import { pick, pickWeighted, rand, shuffle, sleep } from '../../core/utils.js'

const API = 'https://danbooru.donmai.us'
const MAX = 50
const DELAY = 800 // ms entre peticiones

async function api(path) {
  const res = await fetch(API + path, {
    headers: { 'User-Agent': 'KekeBot/1.0' },
    signal: AbortSignal.timeout(20000)
  })
  if (!res.ok) throw new Error(`Danbooru respondió ${res.status}`)
  return res.json()
}

const pretty = s => s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
const stripParens = s => s.replace(/_\(.*\)$/, '')

// Devuelve el personaje guardado, o null si ya existía / no tiene buena imagen
async function importTag(tag) {
  if (await Waifu.exists({ tag })) return null

  const posts = await api(`/posts.json?limit=30&tags=${encodeURIComponent(`${tag} rating:g`)}`)
  const valid = posts.filter(
    p => (p.large_file_url || p.file_url) && p.tag_string_character && p.tag_string_character.split(' ').length === 1
  )
  if (!valid.length) return null

  const post = pick(valid)
  const franchise = (post.tag_string_copyright || '').split(' ').find(c => c && c !== 'original')
  const rarity = pickWeighted(RARITIES)

  return Waifu.create({
    tag,
    name: pretty(stripParens(tag)),
    source: franchise ? pretty(stripParens(franchise)) : 'Desconocido',
    image: post.large_file_url || post.file_url,
    postId: post.id,
    rarity: rarity.id,
    rank: RARITIES.indexOf(rarity)
  })
}

export default {
  name: 'yanderandom',
  aliases: ['danrandom', 'yr'],
  description: 'Importa personajes a la base',
  owner: true,
  hidden: true,
  async run({ args, reply }) {
    const arg = args[0]
    const specific = arg && !/^\d+$/.test(arg)
    const amount = specific ? 1 : Math.min(Math.max(parseInt(arg) || 10, 1), MAX)

    await reply(
      card({
        title: 'YANDERANDOM',
        intro: 'Importando personajes...',
        fields: [['Cantidad', String(amount), '📦']],
        outro: 'ESPERA UN MOMENTO'
      })
    )

    const saved = []
    let error = null

    try {
      if (specific) {
        const w = await importTag(arg.toLowerCase().replace(/\s+/g, '_'))
        if (w) saved.push(w)
      } else {
        let requests = 0
        const limit = amount * 6
        while (saved.length < amount && requests < limit) {
          const tags = await api(
            `/tags.json?search[category]=4&search[order]=count&search[hide_empty]=true&limit=100&page=${rand(1, 10)}`
          )
          requests++
          for (const tag of shuffle(tags)) {
            if (saved.length >= amount || requests >= limit) break
            await sleep(DELAY)
            requests++
            const w = await importTag(tag.name)
            if (w) saved.push(w)
          }
        }
      }
    } catch (err) {
      error = err.message
    }

    const totalDb = await Waifu.countDocuments()
    const names = saved.slice(0, 10).map(w => `☆ ${t(w.name)}`)
    if (saved.length > 10) names.push(`☆ ${t(`y ${saved.length - 10} más...`)}`)

    await reply(
      card({
        title: 'YANDERANDOM',
        intro: saved.length
          ? '¡Importación terminada!'
          : specific
            ? 'Ese personaje ya existe o no tiene imágenes'
            : 'No se pudo guardar nada',
        fields: [
          ['Guardados', String(saved.length), '✅'],
          ['Total en base', String(totalDb), '🗂️'],
          ...(error ? [['Aviso', error, '⚠️']] : [])
        ],
        lines: names,
        outro: 'LISTO PARA USAR .RW'
      })
    )
  }
}
