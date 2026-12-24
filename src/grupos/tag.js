import { usage } from '../../core/style.js'
import { getGroup } from '../../core/utils.js'

export default {
  name: 'tag',
  aliases: ['hidetag', 'notify', 'todos'],
  description: 'Menciona a todos sin que se vean las etiquetas',
  group: true,
  admin: true,
  async run({ sock, msg, from, command, reply, usedPrefix: p }) {
    const m = msg.message?.ephemeralMessage?.message || msg.message
    const body = m?.conversation || m?.extendedTextMessage?.text || m?.imageMessage?.caption || m?.videoMessage?.caption || ''
    // Se toma el texto original para respetar saltos de línea
    let text = body.slice(p.length).trim().slice(command.length).trim()

    // Sin texto: usa el del mensaje al que se responde
    if (!text) {
      const q = m?.extendedTextMessage?.contextInfo?.quotedMessage
      text = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || q?.videoMessage?.caption || ''
    }
    if (!text) return reply(usage('TAG', `${p}tag hola a todos`, `${p}tag (respondiendo a un mensaje)`))

    const meta = await getGroup(sock, from)
    await sock.sendMessage(from, { text, mentions: meta.participants.map(x => x.id) })
  }
}
