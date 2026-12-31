// "keke abre el grupo en 5 min" / "keke cierra en 1 hora" / "keke cancela"
import { getGroup, dropGroup, findParticipant, isBotJid, norm } from './utils.js'

const pendientes = new Map() // un temporizador por grupo
const UNIDAD = { s: 1000, m: 60_000, h: 3_600_000 }

export function leerPedido(texto) {
  const t = String(texto).toLowerCase()
  if (/\bcancela(r)?\b/.test(t)) return { cancelar: true }
  const verbo = t.match(/\b(abr(?:e|es|ir|an|a|as)|cierr(?:a|as|e|es|en)|cerrar)\b/)
  const tiempo = t.match(/\b(?:en|dentro de)\s+(\d{1,4})\s*(segundos?|segs?|s|minutos?|mins?|m|horas?|hrs?|h)\b/)
  if (!verbo || !tiempo) return null
  const ms = Number(tiempo[1]) * UNIDAD[tiempo[2][0]]
  return { abrir: verbo[1].startsWith('abr'), ms, cuando: `${tiempo[1]} ${tiempo[2]}` }
}

// Devuelve true si el mensaje era un pedido de programación
export async function programar({ sock, from, sender, body, isGroup, isOwner, reply }) {
  const pedido = leerPedido(body)
  if (!isGroup || !pedido || (pedido.cancelar && !pendientes.has(from))) return false

  dropGroup(from)
  const meta = await getGroup(sock, from)
  if (!isOwner && !findParticipant(meta, sender)?.admin) {
    await reply('Eso solo lo pueden pedir los admins del grupo 😸')
    return true
  }
  clearTimeout(pendientes.get(from))
  pendientes.delete(from)
  if (pedido.cancelar) {
    await reply('✅ Cancelado, no cambiaré el grupo.')
    return true
  }
  const botAdmin = meta.participants.some(p => p.admin && [p.id, p.lid, p.phoneNumber].some(j => j && isBotJid(sock, norm(j))))
  if (!botAdmin) {
    await reply('Necesito ser admin del grupo para hacer eso 🙀')
    return true
  }
  if (pedido.ms < 1000 || pedido.ms > 24 * UNIDAD.h) {
    await reply('Puedo programarlo desde 1 segundo hasta 24 horas ⏳')
    return true
  }
  pendientes.set(from, setTimeout(async () => {
    pendientes.delete(from)
    try {
      await sock.groupSettingUpdate(from, pedido.abrir ? 'not_announcement' : 'announcement')
      dropGroup(from)
      await sock.sendMessage(from, { text: pedido.abrir ? '🔓 Listo, abrí el grupo como me pidieron.' : '🔒 Listo, cerré el grupo como me pidieron.' })
    } catch (e) {
      console.log('[programar]', e.message)
    }
  }, pedido.ms))
  await reply(`⏳ Vale, ${pedido.abrir ? 'abro' : 'cierro'} el grupo en *${pedido.cuando}*. Para anularlo di *keke cancela*.`)
  return true
}
