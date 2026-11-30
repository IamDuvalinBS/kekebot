// Foto de perfil del bot: acepta imagen, GIF o video corto (envíalo con el comando en el pie, o responde a uno).
import { card, usage } from '../../core/style.js'
import { Pfp } from '../../core/database.js'
import { downloadMediaMessage } from '../../core/baileys.js'
import { unwrapMessage } from '../../core/utils.js'
import { logger } from '../../core/logger.js'

const MAX_BYTES = 8 * 1024 * 1024 // Mongo guarda hasta 16 MB por documento
const MAX_SECONDS = 15

// Busca imagen/video en el mensaje o en el mensaje respondido
function findMedia(msg, from) {
  const ci = msg.message?.extendedTextMessage?.contextInfo
  const candidates = [
    { message: msg.message, key: msg.key },
    ci?.quotedMessage && {
      message: unwrapMessage(ci.quotedMessage),
      key: { remoteJid: from, id: ci.stanzaId, participant: ci.participant, fromMe: false }
    }
  ].filter(Boolean)

  for (const c of candidates) {
    if (c.message?.imageMessage) return { ...c, type: 'image', node: c.message.imageMessage }
    if (c.message?.videoMessage) return { ...c, type: 'video', node: c.message.videoMessage }
  }
  return null
}

export default {
  name: 'setpfp',
  aliases: ['setperfil', 'setfoto', 'pfp', 'cambiarfoto', 'setgif'],
  description: 'Cambia tu foto de perfil (foto, gif o video corto)',
  async run({ sock, msg, from, sender, args, reply, usedPrefix: p }) {
    if (['reset', 'borrar', 'quitar'].includes((args[0] || '').toLowerCase())) {
      await Pfp.deleteOne({ jid: sender })
      return reply(card({ title: 'SETPFP', icon: '🖼️', intro: 'Volví a usar tu foto de WhatsApp', outro: 'CAMBIO LISTO' }))
    }

    const media = findMedia(msg, from)
    if (!media) {
      return reply(usage('SETPFP', `${p}setpfp  (en el pie de una foto, gif o video)`, `Responde a una foto con ${p}setpfp  ·  ${p}setpfp borrar`))
    }

    if (media.type === 'video' && Number(media.node.seconds) > MAX_SECONDS) {
      return reply(card({ title: 'SETPFP', icon: '🖼️', intro: `El video dura demasiado (máx. ${MAX_SECONDS}s)`, fields: [['Dura', `${media.node.seconds}s`, '⏱️']] }))
    }

    let data
    try {
      if (typeof downloadMediaMessage !== 'function') throw new Error('downloadMediaMessage no disponible en esta librería')
      data = await downloadMediaMessage({ key: media.key, message: media.message }, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage })
    } catch (err) {
      logger.error(err, 'setpfp: no se pudo descargar')
      return reply(card({ title: 'SETPFP', icon: '🖼️', intro: 'No pude descargar ese archivo', outro: 'PRUEBA CON OTRO' }))
    }

    if (data.length > MAX_BYTES) {
      return reply(card({ title: 'SETPFP', icon: '🖼️', intro: 'El archivo pesa demasiado (máx. 8 MB)', fields: [['Pesa', `${(data.length / 1048576).toFixed(1)} MB`, '📦']] }))
    }

    const isVideo = media.type === 'video'
    await Pfp.findOneAndUpdate(
      { jid: sender },
      { data, mime: media.node.mimetype || (isVideo ? 'video/mp4' : 'image/jpeg'), video: isVideo, gif: isVideo && !!media.node.gifPlayback },
      { upsert: true }
    )

    await reply(
      card({
        title: 'SETPFP',
        icon: '🖼️',
        intro: '¡Perfil actualizado!',
        fields: [['Tipo', isVideo ? (media.node.gifPlayback ? 'GIF' : 'Video') : 'Foto', '🎞️'], ['Míralo en', `${p}perfil`, '🌟']],
        outro: 'QUÉ BIEN TE VES'
      })
    )
  }
}
