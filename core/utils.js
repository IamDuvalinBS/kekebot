export const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min
export const pick = arr => arr[Math.floor(Math.random() * arr.length)]
export const fmt = n => Math.round(n).toLocaleString('en-US')

export function pickWeighted(items) {
  const total = items.reduce((s, i) => s + i.weight, 0)
  let r = Math.random() * total
  for (const item of items) if ((r -= item.weight) < 0) return item
  return items[0]
}

export function formatTime(ms) {
  const s = Math.ceil(ms / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`, (sec || !(d || h || m)) && `${sec}s`]
    .filter(Boolean)
    .join(' ')
}

export const getMentioned = msg =>
  msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || []

// Fecha actual según la zona horaria configurada
export const nowInTz = tz => new Date(new Date().toLocaleString('en-US', { timeZone: tz }))

export const shuffle = arr => [...arr].sort(() => Math.random() - 0.5)
export const sleep = ms => new Promise(r => setTimeout(r, ms))

// Acepta: 5000, 5,000, 5k, 1.5m, all, todo
export function parseAmount(input, max = 0) {
  const s = String(input ?? '').toLowerCase().replace(/,/g, '').trim()
  if (['all', 'todo'].includes(s)) return max
  const m = s.match(/^(\d+(?:\.\d+)?)([km])?$/)
  if (!m) return NaN
  return Math.floor(Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2]] || 1))
}

export async function fetchBuffer(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'KekeBot/1.0' }, signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}
