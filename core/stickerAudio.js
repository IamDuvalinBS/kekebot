// Sticker con audio (beta de WhatsApp): la librería no lo soporta, se arma a mano (igual que en Mambo)
import fs from 'node:fs'
import { ffmpeg, conTemporal, esAnimado } from './sticker.js'

export const MAX_SEG = 30

export const prepararAudio = buffer => conTemporal(async tmp => {
  await fs.promises.writeFile(tmp('in'), buffer)
  const log = await ffmpeg(['-i', tmp('in'), '-vn', '-t', String(MAX_SEG), '-c:a', 'aac', '-b:a', '64k', '-ar', '44100', '-ac', '1', '-movflags', '+faststart', tmp('out.m4a')])
  const t = [...String(log).matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop()
  const seconds = t ? Math.max(1, Math.ceil(t[1] * 3600 + t[2] * 60 + Number(t[3]))) : MAX_SEG
  return { buffer: await fs.promises.readFile(tmp('out.m4a')), mimetype: 'audio/mp4', seconds: Math.min(seconds, MAX_SEG) }
})

const varint = n => {
  const out = []
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128)
  out.push(n)
  return Buffer.from(out)
}
const campo = (num, data) => Buffer.concat([varint(num * 8 + 2), varint(data.length), data])

export async function enviarStickerConAudio({ sock, from, msg, sticker, audio }) {
  const mod = await import('@fer2809fl/baileys')
  const lib = mod.default && typeof mod.default === 'object' ? { ...mod, ...mod.default } : mod
  const Message = lib.proto.Message
  if (!Message.__audioSticker) {
    const original = Message.encode
    Message.encode = function (m, w) {
      const out = original.call(this, m, w)
      if (m?.__audioSticker) out.uint32(134 * 8 + 2).bytes(m.__audioSticker) // audioStickerMessage
      return out
    }
    Message.__audioSticker = true
  }

  const upload = { upload: sock.waUploadToServer }
  const [{ stickerMessage }, { audioMessage }] = await Promise.all([
    lib.prepareWAMessageMedia({ sticker }, upload),
    lib.prepareWAMessageMedia({ audio: audio.buffer, mimetype: audio.mimetype, seconds: audio.seconds, ptt: false }, upload)
  ])
  stickerMessage.isAnimated = esAnimado(sticker)

  const full = lib.generateWAMessageFromContent(from, { stickerMessage }, { userJid: sock.user?.id, quoted: msg })
  const quoted = full.message.stickerMessage
  delete full.message.stickerMessage
  const bytes = Buffer.concat([
    Buffer.from(Message.StickerMessage.encode(quoted).finish()),
    campo(26, Buffer.from(Message.AudioMessage.encode(audioMessage).finish()))
  ])
  full.message.__audioSticker = campo(1, campo(26, bytes))
  await sock.relayMessage(from, full.message, { messageId: full.key.id })
}
