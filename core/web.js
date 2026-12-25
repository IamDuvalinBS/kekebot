// Puente con la página: premium de KekeBot y vínculo del número con la cuenta.
import { config } from './config.js'
import { logger } from './logger.js'

const cache = new Map()
const NADA = { vinculado: false, premium: false, hasta: 0 }

const url = (ruta, params) => `${config.webUrl}/api/bot/${ruta}?${new URLSearchParams({ key: config.webKey, ...params })}`

export async function estadoPremium(numero, forzar = false) {
  const jid = String(numero || '').replace(/\D/g, '')
  if (!jid) return { ...NADA, sinNumero: true }
  if (!config.webKey) return { ...NADA, error: true }
  const hit = cache.get(jid)
  if (!forzar && hit && Date.now() - hit.at < (hit.v.premium ? 120_000 : 20_000)) return hit.v
  try {
    const res = await fetch(url('premium', { jid, bot: 'keke' }), { signal: AbortSignal.timeout(8000) })
    const d = await res.json()
    // `bot: 'keke'` confirma que la página ya está actualizada (si no, contestaría con el premium de Mambo)
    if (!res.ok || !d.ok || d.bot !== 'keke') throw new Error(d.error || `HTTP ${res.status}`)
    const v = { vinculado: !!d.vinculado, premium: !!d.premium, hasta: Number(d.hasta) || 0 }
    cache.set(jid, { at: Date.now(), v })
    if (cache.size > 2000) cache.delete(cache.keys().next().value)
    return v
  } catch (err) {
    logger.warn(`premium: no pude preguntar a la página (${err.message})`)
    return { ...NADA, error: true }
  }
}

export async function vincularNumero(numero, code) {
  if (!config.webKey) return { ok: false, error: 'Falta configurar KEKE_WEB_KEY' }
  const jid = String(numero).replace(/\D/g, '')
  try {
    const res = await fetch(url('vincular', { jid, code }), { method: 'POST', signal: AbortSignal.timeout(10_000) })
    const d = await res.json()
    cache.delete(jid)
    return res.ok && d.ok ? { ok: true, nombre: d.nombre || '' } : { ok: false, error: d.error || `HTTP ${res.status}` }
  } catch (err) {
    return { ok: false, error: `No pude hablar con la página (${err.message})` }
  }
}

export function avisoPremium(estado, p) {
  if (estado.sinNumero) return 'No puedo ver tu número. Escríbeme por privado'
  if (estado.error) return 'No pude comprobar tu premium, intenta en un momento'
  if (!estado.vinculado) return `Este comando es premium. Entra a ${config.webUrl} › Perfil › Mi WhatsApp, genera tu código y usa ${p}vincular CÓDIGO`
  return `Este comando es premium. Consigue tus 3 sellos en ${config.webUrl} › Misiones › Premium KekeBot`
}
