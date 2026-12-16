// Motor de importación desde Danbooru para .yandere y .yanderandom.
// Guarda en la colección de Mongo "Waifu" de ESTE bot (core/database.js).
// Variables de entorno propias (todas opcionales, prefijo KEKE_):
//   KEKE_DANBOORU_URL, KEKE_DANBOORU_LOGIN, KEKE_DANBOORU_KEY, KEKE_DANBOORU_RATINGS (def. "g")
//   KEKE_YANDERE_MAX_POSTS (60000), KEKE_YANDERE_MAX_POSTS_RANDOM (8000),
//   KEKE_YANDERE_GALLERY_MAX (60), KEKE_YANDERE_MAX_CHARS_POST (3)
import { Waifu } from './database.js'
import { RARITIES } from './rarity.js'
import { pickWeighted, rand, shuffle, sleep } from './utils.js'

const BASE = process.env.KEKE_DANBOORU_URL || 'https://danbooru.donmai.us'
const UA = 'KekeBot/1.0'
const CATEGORY_COPYRIGHT = 3

const MAIN_WIDTH = 600
const GALLERY_WIDTH = 400
const PER_PAGE = 200
const MAX_PAGES = 1000
const PAGE_PAUSE_MS = 220
const MAX_POOL_PAGES = 50
const MB = 1024 * 1024

const int = (name, def) => {
  const n = Number(process.env[name])
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : def
}

export const MAX_POSTS_DEFAULT = int('KEKE_YANDERE_MAX_POSTS', 60000)
const MAX_POSTS_RANDOM = int('KEKE_YANDERE_MAX_POSTS_RANDOM', 8000)
const GALLERY_MAX = int('KEKE_YANDERE_GALLERY_MAX', 60)
const MAX_CHARS_PER_POST = int('KEKE_YANDERE_MAX_CHARS_POST', 3)

const RATINGS = new Set(
  (process.env.KEKE_DANBOORU_RATINGS || 'g').split(',').map(s => s.trim()).filter(Boolean)
)
const AUTH =
  process.env.KEKE_DANBOORU_LOGIN && process.env.KEKE_DANBOORU_KEY
    ? 'Basic ' + Buffer.from(`${process.env.KEKE_DANBOORU_LOGIN}:${process.env.KEKE_DANBOORU_KEY}`).toString('base64')
    : null

const FIELDS = [
  'id', 'md5', 'parent_id', 'rating', 'score', 'image_width', 'file_size', 'file_url', 'large_file_url',
  'tag_string', 'tag_string_character', 'tag_string_copyright', 'is_deleted', 'is_banned'
].join(',')

const MAIN_EXCLUDED_TAGS = new Set([
  'comic', '4koma', 'monochrome', 'greyscale', 'sketch', 'lineart', '3d', 'photo_(medium)', 'ai-generated', 'text_focus'
])
const NUDITY_TAGS = [
  'nude', 'completely_nude', 'topless', 'bottomless', 'nipples', 'areolae', 'pussy', 'anus', 'penis', 'testicles',
  'pubic_hair', 'uncensored', 'censored', 'mosaic_censoring', 'bar_censor', 'convenient_censoring', 'novelty_censor',
  'nipple_slip', 'sex', 'vaginal', 'anal', 'fellatio', 'oral', 'cum', 'ejaculation', 'masturbation', 'fingering',
  'paizuri', 'handjob', 'rape', 'futanari'
]
const MINOR_TAGS = ['loli', 'shota', 'toddler', 'toddlercon', 'child', 'baby', 'infant', 'aged_down', 'underage']
const BLOCKED_TAGS = new Set([...NUDITY_TAGS, ...MINOR_TAGS])
const IGNORED_SERIES = new Set(['original', 'tagme', 'copyright_request', 'vocaloid', 'virtual_youtuber'])

const words = s => String(s || '').split(/\s+/).filter(Boolean)
const unique = arr => [...new Set(arr.filter(Boolean))]
const bump = (obj, key, n = 1) => { obj[key] = (obj[key] || 0) + n }

async function api(path, params = {}, retries = 3) {
  const qs = new URLSearchParams(params).toString()
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ''}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json', ...(AUTH ? { Authorization: AUTH } : {}) },
        signal: AbortSignal.timeout(40000)
      })
      if (res.ok) return await res.json()
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await sleep(2500 * (attempt + 1))
        continue
      }
      let detail = ''
      try { const j = await res.json(); detail = j.message || j.error || '' } catch {}
      throw new Error(detail || `Danbooru respondió ${res.status}`)
    } catch (err) {
      if (err.name === 'TimeoutError' && attempt < retries) {
        await sleep(2500 * (attempt + 1))
        continue
      }
      throw err
    }
  }
}

async function fetchPosts(params) {
  try {
    return await api('/posts.json', { ...params, only: FIELDS })
  } catch {
    return api('/posts.json', params)
  }
}

const normalize = s => String(s || '').toLowerCase().replace(/_\([^)]*\)$/, '').replace(/[^a-z0-9]/g, '')
const nameKey = (name, series) => `n:${normalize(name)}|${normalize(series)}`

function pretty(tag) {
  return tag
    .replace(/_\([^)]*\)$/, '')
    .replace(/_/g, ' ')
    .replace(/\b\p{L}/gu, c => c.toUpperCase())
    .trim()
}

async function buildIndex() {
  const rows = await Waifu.find({}, 'tag name source image gallery').lean()
  const byTag = new Map()
  const byName = new Map()
  for (const w of rows) {
    byTag.set(w.tag, w)
    byName.set(nameKey(w.name, w.source), w)
  }
  return { find: (tag, series) => byTag.get(tag) || byName.get(nameKey(pretty(tag), series || '')) || null }
}

function seriesOf(post, preferred) {
  const series = words(post.tag_string_copyright).filter(t => !IGNORED_SERIES.has(t))
  if (preferred && series.includes(preferred)) return preferred
  return series.find(t => !/_\(series\)$/.test(t)) || series[0] || null
}

function pickImages(post) {
  const ok = u => u && /\.(jpe?g|png|webp)(\?|$)/i.test(u)
  const out = []
  if (ok(post.large_file_url)) out.push(post.large_file_url)
  if (ok(post.file_url) && !out.includes(post.file_url) && (post.file_size || 0) <= 8 * MB) out.push(post.file_url)
  if (!out.length && ok(post.file_url)) out.push(post.file_url)
  return out
}

function rejection(post, tags) {
  if (post.is_deleted || post.is_banned) return 'post eliminado'
  if (!RATINGS.has(post.rating)) return 'rating no permitido'
  if (tags.some(t => BLOCKED_TAGS.has(t))) return 'contenido no permitido'
  if ((post.image_width ?? 0) < GALLERY_WIDTH) return 'imagen muy pequeña'
  return null
}

const newGroup = (tag, series) => ({
  tag, series, gender: 'Femenino', gallery: [], keys: new Set(), solo: null, group: null, first: null
})

function collect(groups, post, { hint = null, maxChars = MAX_CHARS_PER_POST, rejections }) {
  const tags = words(post.tag_string)
  const why = rejection(post, tags)
  if (why) { bump(rejections, why); return 0 }

  const chars = words(post.tag_string_character)
  if (!chars.length) { bump(rejections, 'sin personaje identificable'); return 0 }
  if (chars.length > maxChars) { bump(rejections, 'demasiados personajes en la imagen'); return 0 }

  const images = pickImages(post)
  if (!images.length) { bump(rejections, 'sin archivo'); return 0 }

  const seriesTag = seriesOf(post, hint)
  const series = seriesTag ? pretty(seriesTag) : 'Desconocido'
  const gender = tags.includes('1boy') || tags.includes('male_focus') ? 'Masculino' : 'Femenino'
  const alone = chars.length === 1
  const strict = (post.image_width ?? 0) >= MAIN_WIDTH && !tags.some(t => MAIN_EXCLUDED_TAGS.has(t))
  const item = { id: post.id, imgs: images, score: post.score ?? 0 }

  for (const tag of chars) {
    let g = groups.get(tag)
    if (!g) groups.set(tag, (g = newGroup(tag, series)))
    if (!g.first) { g.first = item; g.gender = gender }
    if (strict && alone && !g.solo) g.solo = item
    if (strict && !alone && !g.group) g.group = item
    const key = post.md5 || String(post.id)
    if (g.gallery.length < GALLERY_MAX && !g.keys.has(key)) {
      g.keys.add(key)
      g.gallery.push(images[0])
    }
  }
  return 1
}

async function countPosts(tags) {
  try {
    const d = await api('/counts/posts.json', { tags }, 1)
    return Number(d?.counts?.posts) || 0
  } catch {
    return 0
  }
}

async function scan({ tags, hint = null, max = MAX_POSTS_DEFAULT, maxPages = MAX_PAGES, onProgress = null, maxChars }) {
  const groups = new Map()
  const rejections = {}
  const total = await countPosts(tags)
  let seen = 0
  let accepted = 0
  let incomplete = null

  for (let page = 1; page <= maxPages && seen < max; page++) {
    let batch
    try {
      batch = await fetchPosts({ tags, limit: PER_PAGE, page })
    } catch (err) {
      incomplete = err.message
      break
    }
    if (!Array.isArray(batch) || !batch.length) break
    for (const post of batch) {
      if (seen >= max) break
      seen++
      accepted += collect(groups, post, { hint, maxChars, rejections })
    }
    if (onProgress && page % 50 === 0) await onProgress({ seen, total, characters: groups.size })
    if (batch.length < PER_PAGE) break
    await sleep(PAGE_PAUSE_MS)
  }
  return { groups, rejections, seen, accepted, total, incomplete }
}

async function saveGroups(groups, { newLimit = Infinity } = {}) {
  const index = await buildIndex()
  const added = []
  const updated = []
  const docs = []
  const updates = []
  let newPhotos = 0

  for (const g of groups.values()) {
    if (!g.gallery.length) continue
    const name = pretty(g.tag)
    const existing = index.find(g.tag, g.series)

    if (existing) {
      const before = existing.gallery?.length ? existing.gallery : unique([existing.image])
      const merged = unique([...before, ...g.gallery]).slice(0, GALLERY_MAX)
      const fresh = merged.length - before.length
      if (fresh > 0) {
        newPhotos += fresh
        updates.push({ updateOne: { filter: { _id: existing._id }, update: { $set: { gallery: merged } } } })
        updated.push({ name: existing.name, source: existing.source, fresh })
      }
      continue
    }
    if (docs.length >= newLimit) continue

    const main = g.solo || g.group || g.first
    const image = main.imgs[0]
    const rarity = pickWeighted(RARITIES)
    docs.push({
      tag: g.tag,
      name,
      source: g.series,
      image,
      postId: main.id,
      gender: g.gender,
      link: `${BASE}/posts/${main.id}`,
      score: main.score,
      gallery: unique([image, ...g.gallery]).slice(0, GALLERY_MAX),
      rarity: rarity.id,
      rank: RARITIES.indexOf(rarity)
    })
  }

  for (let i = 0; i < docs.length; i += 500) {
    const chunk = docs.slice(i, i + 500)
    let saved = []
    try {
      saved = await Waifu.insertMany(chunk, { ordered: false })
    } catch (err) {
      saved = err.insertedDocs || [] // duplicados u otros fallos: se quedan las que sí entraron
    }
    for (const w of saved) {
      newPhotos += w.gallery.length
      added.push({ id: w._id, name: w.name, source: w.source, rarity: w.rarity, image: w.image, gallery: w.gallery })
    }
  }
  if (updates.length) await Waifu.bulkWrite(updates, { ordered: false })
  return { added, updated, newPhotos }
}

function result(read, saved) {
  const reason = Object.entries(read.rejections).sort((a, b) => b[1] - a[1])[0]?.[0] || read.incomplete || 'sin resultados'
  return {
    ok: saved.added.length > 0 || saved.newPhotos > 0,
    ...saved,
    rejections: read.rejections,
    seen: read.seen,
    total: read.total,
    found: read.groups.size,
    incomplete: read.incomplete,
    reason
  }
}

export function parseLink(text) {
  const t = String(text || '').trim()
  if (/^\d+$/.test(t)) return { type: 'post', id: parseInt(t, 10) }
  let u
  try { u = new URL(t) } catch { return null }
  if (!/(^|\.)donmai\.us$/i.test(u.hostname)) return null
  const path = u.pathname
  let m = path.match(/^\/posts\/(\d+)/i)
  if (m) return { type: 'post', id: +m[1] }
  m = path.match(/^\/pools\/(\d+)/i)
  if (m) return { type: 'pool', id: +m[1] }
  if (/^\/posts\/?$/i.test(path)) return { type: 'search', tags: u.searchParams.get('tags') || '' }
  m = path.match(/^\/wiki_pages\/([^/]+)/i)
  if (m) {
    let name = m[1]
    try { name = decodeURIComponent(name) } catch {}
    return { type: 'series', tag: name.toLowerCase().replace(/\s+/g, '_') }
  }
  return null
}

async function randomSeries() {
  const rows = await api('/tags.json', {
    'search[category]': CATEGORY_COPYRIGHT,
    'search[order]': 'count',
    limit: 100,
    page: rand(1, 8)
  })
  return (Array.isArray(rows) ? rows : [])
    .filter(t => (t.post_count ?? 0) >= 300 && !IGNORED_SERIES.has(t.name) && !/_\(series\)$/.test(t.name))
    .map(t => t.name)
}

export async function addSeries(series, { max = MAX_POSTS_DEFAULT, onProgress = null } = {}) {
  const read = await scan({ tags: `${series} order:score`, hint: series, max, onProgress })
  return { ...result(read, await saveGroups(read.groups)), found: read.groups.size }
}

// Elige `count` series al azar y agrega todos sus personajes
export async function addRandomAnimes(count = 5, onSeries) {
  const summary = []
  const used = new Set()
  for (let i = 0; i < count; i++) {
    let series
    try {
      series = shuffle((await randomSeries()).filter(s => !used.has(s)))[0]
    } catch {
      continue
    }
    if (!series) continue
    used.add(series)
    try {
      const r = await addSeries(series, { max: MAX_POSTS_RANDOM })
      summary.push({ series, ...r })
      if (onSeries) await onSeries(series, r)
    } catch {
      summary.push({ series, added: [], updated: [], newPhotos: 0, rejections: { 'error de consulta': 1 } })
    }
  }
  return summary
}

export async function addByLink(link, { max = MAX_POSTS_DEFAULT, onProgress = null } = {}) {
  const p = parseLink(link)
  if (!p) return { ok: false, reason: 'link inválido (usa un link de danbooru.donmai.us)' }

  if (p.type === 'series') return addSeries(p.tag, { max, onProgress })

  if (p.type === 'post') {
    const post = await api(`/posts/${p.id}.json`)
    if (!post?.id) return { ok: false, reason: 'el post no existe o fue eliminado' }
    const groups = new Map()
    const rejections = {}
    collect(groups, post, { maxChars: 99, rejections })
    const saved = await saveGroups(groups, { newLimit: 1 })
    return result({ groups, rejections, seen: 1, total: 1, incomplete: null }, saved)
  }

  if (p.type === 'pool') {
    const read = await scan({ tags: `pool:${p.id}`, max, maxPages: MAX_POOL_PAGES, onProgress, maxChars: 99 })
    return result(read, await saveGroups(read.groups))
  }

  let tags = words(p.tags).filter(t => !t.startsWith('rating:'))
  if (!tags.length) return { ok: false, reason: 'la búsqueda no tiene tags' }
  if (!tags.some(t => t.startsWith('order:'))) tags = [...tags, 'order:score']
  const read = await scan({ tags: tags.join(' '), max, onProgress })
  return result(read, await saveGroups(read.groups))
}
