import { jidNormalizedUser } from './baileys.js'
import { config } from './config.js'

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

// ───── Mensajes y usuarios ─────
const WRAPPERS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage']

// Saca el mensaje real de los envoltorios (mensajes temporales, ver una vez...)
export function unwrapMessage(m) {
  let cur = m
  for (let i = 0; i < 5 && cur; i++) {
    const key = WRAPPERS.find(w => cur[w]?.message)
    if (!key) break
    cur = cur[key].message
  }
  return cur
}

// Objetivo de un comando: mención, mensaje respondido o un número escrito (args)
export function getTarget(msg, args = []) {
  const ci = msg.message?.extendedTextMessage?.contextInfo
  const raw = ci?.mentionedJid?.[0] || ci?.participant
  if (raw) return jidNormalizedUser(raw)
  const digits = args.map(a => String(a).replace(/\D/g, '')).find(d => d.length >= 8 && d.length <= 15)
  return digits ? `${digits}@s.whatsapp.net` : null
}

export const isBotJid = (sock, jid) =>
  [sock.user?.id, sock.user?.lid].filter(Boolean).map(jidNormalizedUser).includes(jid)

export const tag = jid => `@${String(jid).split('@')[0]}`

export const fmtDate = (date, tz) =>
  new Date(date).toLocaleDateString('es-MX', { timeZone: tz, day: 'numeric', month: 'long', year: 'numeric' })

// ───── Grupos (metadata con caché, compatible con LID) ─────
const groupCache = new Map()

export const norm = jid => (jid ? jidNormalizedUser(jid) : jid)

// ids con los que puede aparecer un participante (jid normal, lid o número)
export const idsOf = p => [p.id, p.lid, p.phoneNumber].filter(Boolean).map(norm)

export const isSame = (p, jid) => idsOf(p).includes(norm(jid))

export async function getGroup(sock, jid) {
  const hit = groupCache.get(jid)
  if (hit && Date.now() - hit.at < 60_000) return hit.meta
  const meta = await sock.groupMetadata(jid)
  groupCache.set(jid, { meta, at: Date.now() })
  return meta
}

export const dropGroup = jid => groupCache.delete(jid)

export const findParticipant = (meta, jid) => meta.participants.find(p => isSame(p, jid))

// ───── Rangos: dueño (todo) y owner (los comandos de owner; el dueño también puede) ─────
const numberOf = jid => String(jid || '').split('@')[0].split(':')[0]

// Un mismo número de México llega como 521… o 52…: se compara siempre sin el "1"
const normNumber = text => {
  const n = String(text || '').replace(/\D/g, '')
  return /^521\d{10}$/.test(n) ? `52${n.slice(3)}` : n
}

const inList = (list, jid) => {
  const n = normNumber(numberOf(jid))
  return list.some(o => o === jid || normNumber(numberOf(o)) === n)
}

export const isDueno = jid => inList(config.duenos, jid)
export const isOwner = jid => isDueno(jid) || inList(config.owners, jid)
