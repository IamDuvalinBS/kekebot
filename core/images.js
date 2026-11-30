// Busca la foto de una cosa en Wikipedia y la guarda en Mongo para no repetir la búsqueda.
import { ThingImage } from './database.js'

async function wikiImage(query, lang) {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=search` +
    `&gsrsearch=${encodeURIComponent(query)}&gsrlimit=6&prop=pageimages&piprop=thumbnail&pithumbsize=800`
  const res = await fetch(url, { headers: { 'User-Agent': 'KekeBot/1.0' }, signal: AbortSignal.timeout(15000) })
  if (!res.ok) return null
  const data = await res.json()
  const pages = Object.values(data.query?.pages || {})
    .filter(p => p.thumbnail?.source)
    .sort((a, b) => a.index - b.index) // el resultado más relevante primero
  return pages[0]?.thumbnail.source || null
}

export async function getThingImage(thing) {
  if (thing.image) return thing.image

  const cached = await ThingImage.findOne({ id: thing.id })
  if (cached) return cached.url

  for (const lang of ['es', 'en']) {
    const url = await wikiImage(thing.query || thing.name, lang)
    if (url) {
      await ThingImage.updateOne({ id: thing.id }, { url }, { upsert: true })
      return url
    }
  }
  return null
}
