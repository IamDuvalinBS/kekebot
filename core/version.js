// Versión actual de WhatsApp Web (si es vieja, WhatsApp cierra con 405). La usan el bot principal y los subbots.
import { logger } from './logger.js'

const RESPALDO = [2, 3000, 1056665813] // solo si no se puede leer la actual
let cache = null

export async function versionWA() {
  // WA_VERSION=2.3000.xxxxxxxxxx permite forzarla desde Render sin tocar código
  const fija = process.env.WA_VERSION?.split('.').map(Number)
  if (fija?.length === 3 && fija.every(Number.isFinite)) return fija
  if (cache && cache.hasta > Date.now()) return cache.v
  try {
    const res = await fetch('https://web.whatsapp.com/sw.js', {
      headers: {
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
        'sec-fetch-site': 'none',
        accept: '*/*'
      },
      signal: AbortSignal.timeout(10_000)
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const rev = (await res.text()).match(/\\?"client_revision\\?":\s*(\d+)/)?.[1]
    if (!rev) throw new Error('sw.js sin client_revision')
    logger.info(`Versión de WhatsApp Web: 2.3000.${rev}`)
    cache = { v: [2, 3000, Number(rev)], hasta: Date.now() + 10 * 60_000 }
    return cache.v
  } catch (err) {
    logger.warn(`No pude leer la versión de WhatsApp (${err.message}), uso ${RESPALDO.join('.')}`)
    return RESPALDO
  }
}
