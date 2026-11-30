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
