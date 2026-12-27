import { downloadMediaMessage } from '@fer2809fl/baileys'
import { crearSticker, esAnimado, esVideo, ffmpeg, conTemporal } from '../../core/sticker.js'
import { prepararAudio, enviarStickerConAudio, MAX_SEG } from '../../core/stickerAudio.js'
import { StickerAction, ACCIONES, hashDe, ejecutar } from '../../core/stickerAcciones.js'
import { unwrapMessage, getGroup, findParticipant } from '../../core/utils.js'
import fs from 'node:fs'

const pendientes = new Map() // imagen/video esperando su audio
const ESPERA = 3 * 60_000

function contexto(msg) {
  const m = msg.message
  const ci = m.extendedTextMessage?.contextInfo || m.imageMessage?.contextInfo || m.videoMessage?.contextInfo
  const q = ci?.quotedMessage ? unwrapMessage(ci.quotedMessage) || ci.quotedMessage : null
  return { q, key: ci && { remoteJid: msg.key.remoteJid, id: ci.stanzaId, participant: ci.participant } }
}
const bajar = (key, message) => downloadMediaMessage({ key, message }, 'buffer', {})
const visual = m => m && (m.imageMessage || m.videoMessage || m.stickerMessage)

async function media(msg) {
  if (visual(msg.message)) return bajar(msg.key, msg.message)
  const { q, key } = contexto(msg)
  return visual(q) ? bajar(key, q) : null
}
const opciones = msg => ({ autor: msg.pushName || 'KEKE' })
const enviar = (sock, from, msg, sticker) => sock.sendMessage(from, { sticker, isAnimated: esAnimado(sticker) }, { quoted: msg })

async function armar({ sock, msg, from, reply }, img, audio) {
  reply('⏳ Tu sticker se está generando, espera un momento...').catch(() => {})
  const sticker = await crearSticker(img, { ...opciones(msg), segundos: audio.seconds })
  try {
    await enviarStickerConAudio({ sock, from, msg, sticker, audio })
  } catch (e) {
    console.log('[saudio]', e.message)
    await enviar(sock, from, msg, sticker)
    await reply('⚠️ No pude adjuntar el audio; te mandé el sticker sin sonido.')
  }
}

async function conAudio(ctx) {
  const { sock, msg, from, sender, reply, usedPrefix: p } = ctx
  const id = `${from}|${sender}`
  for (const [k, v] of pendientes) if (Date.now() - v.at > ESPERA) pendientes.delete(k)
  const { q, key } = contexto(msg)
  const audioRaw = q?.audioMessage ? await bajar(key, q) : null
  const img = (await media(msg)) || (audioRaw && pendientes.get(id)?.buffer)
  if (!img) return reply(`🎧 Responde a un sticker, imagen o video con *${p}saudio*.`)

  let audio = null
  if (audioRaw) audio = await prepararAudio(audioRaw)
  else if (esVideo(img)) audio = await prepararAudio(img).catch(() => null)
  if (!audio) {
    pendientes.set(id, { buffer: img, at: Date.now() })
    while (pendientes.size > 20) pendientes.delete(pendientes.keys().next().value)
    return reply(`🎧 Guardado. Ahora manda una *nota de voz o audio* (máx. ${MAX_SEG} s, tienes 3 minutos).`)
  }
  await armar(ctx, img, audio)
  pendientes.delete(id)
}

async function acciones(ctx, sub) {
  const { sock, msg, from, sender, isGroup, isOwner, reply, usedPrefix: p } = ctx
  if (!isGroup) return reply('🧷 Los stickers de acción solo funcionan en grupos.')
  if (!isOwner && !findParticipant(await getGroup(sock, from), sender)?.admin) return reply('🚫 Solo admins.')
  const { q } = contexto(msg)

  if (sub === 'eliminar') {
    const r = await StickerAction.deleteOne({ chat: from, hash: hashDe(q?.stickerMessage) })
    return reply(r.deletedCount ? '🗑️ Acción eliminada.' : `Responde al sticker registrado con *${p}s eliminar*.`)
  }
  let hash = hashDe(q?.stickerMessage)
  if (!hash) {
    const img = await media(msg)
    if (!img || esVideo(img)) return reply(`Responde a una imagen o sticker con *${p}s ${sub}*.`)
    const sent = await enviar(sock, from, msg, await crearSticker(img, opciones(msg)))
    hash = hashDe(sent?.message?.stickerMessage)
  }
  if (!hash) return reply('No pude leer ese sticker, intenta otra vez.')
  await StickerAction.updateOne({ chat: from, hash }, { action: sub }, { upsert: true })
  return reply(`🧷 Registrado: cuando un admin mande ese sticker, el bot ${ACCIONES[sub]}.`)
}

const seguro = fn => async ctx => {
  try {
    await fn(ctx)
  } catch (e) {
    console.log('[sticker]', e.message)
    await ctx.reply(`❌ No pude hacer el sticker: ${String(e.message).slice(0, 150)}`)
  }
}

export default [
  {
    name: 's',
    aliases: ['sticker', 'stiker'],
    description: 'Sticker de imagen o video (s audio = con sonido, s help = acciones)',
    run: seguro(async ctx => {
      const { sock, msg, from, args, reply, usedPrefix: p } = ctx
      const sub = args[0]?.toLowerCase()
      if (sub === 'audio') return conAudio(ctx)
      if (sub === 'help') return reply(`🧷 *STICKERS DE ACCIÓN* (admins)\nResponde a una imagen o sticker con *${p}s <acción>*:\n${Object.keys(ACCIONES).join(', ')}\n\nPara quitarlo: *${p}s eliminar* respondiendo al sticker.`)
      if (sub === 'eliminar' || Object.hasOwn(ACCIONES, sub || '')) return acciones(ctx, sub)
      const buffer = await media(msg)
      if (!buffer) return reply(`🖼️ Responde a una imagen, video o GIF con *${p}s*.`)
      await enviar(sock, from, msg, await crearSticker(buffer, opciones(msg)))
    })
  },
  { name: 'saudio', aliases: ['s2'], description: 'Sticker con audio', run: seguro(conAudio) },
  {
    name: 'toimg',
    aliases: ['img'],
    description: 'Convierte un sticker sin movimiento en imagen',
    run: seguro(async ({ sock, msg, from, reply }) => {
      const buffer = await media(msg)
      if (!buffer || esAnimado(buffer)) return reply('Responde a un sticker sin movimiento.')
      const image = await conTemporal(async tmp => {
        await fs.promises.writeFile(tmp('in.webp'), buffer)
        await ffmpeg(['-i', tmp('in.webp'), '-frames:v', '1', tmp('out.png')])
        return fs.promises.readFile(tmp('out.png'))
      })
      await sock.sendMessage(from, { image }, { quoted: msg })
    })
  },
  {
    // Audio o nota de voz de alguien con un sticker en espera (.saudio)
    category: 'sticker',
    async before(ctx) {
      const { msg, from, sender } = ctx
      if (!msg.message.audioMessage) return false
      const id = `${from}|${sender}`
      const espera = pendientes.get(id)
      if (!espera || Date.now() - espera.at > ESPERA) return false
      pendientes.delete(id) // se quita ya, para no crear dos con audios seguidos
      await seguro(async () => armar(ctx, espera.buffer, await prepararAudio(await bajar(msg.key, msg.message))))(ctx)
      return true
    }
  },
  {
    // Se activa al mandar un sticker registrado
    category: 'sticker',
    async before(ctx) {
      const hash = ctx.isGroup && hashDe(ctx.msg.message.stickerMessage)
      if (!hash) return false
      const found = await StickerAction.findOne({ chat: ctx.from, hash }).lean()
      if (!found) return false
      await ejecutar(ctx, found.action).catch(e => console.log('[sticker-accion]', e.message))
      return true
    }
  }
]
