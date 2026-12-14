import os from 'node:os'
import mongoose from 'mongoose'
import { card } from '../../core/style.js'
import { formatTime } from '../../core/utils.js'

// Ping real: mide cuánto tarda WhatsApp en confirmar un mensaje que enviamos (ida y vuelta),
// y cuánto tarda MongoDB en responder. Antes se restaba la hora del mensaje (en segundos) contra
// Date.now(), así que casi siempre daba 0.
const ms = t0 => Math.max(1, Math.round(performance.now() - t0))

async function dbPing() {
  try {
    const t0 = performance.now()
    await mongoose.connection.db.admin().ping()
    return ms(t0)
  } catch {
    return null
  }
}

export default {
  name: 'ping',
  aliases: ['p', 'pong', 'latencia', 'speed'],
  description: 'Ver latencia real y estado del bot',
  async run({ sock, from, msg, reply }) {
    const t0 = performance.now()
    const sent = await sock.sendMessage(from, { text: '🏓 _Midiendo..._' }, { quoted: msg })
    const wa = ms(t0)
    const db = await dbPing()

    const mem = process.memoryUsage().rss / 1024 / 1024
    const text = card({
      title: 'PING',
      intro: '¡Estoy activo!',
      fields: [
        ['WhatsApp', `${wa} ms`, '⚡'],
        ['Base de datos', db == null ? 'sin respuesta' : `${db} ms`, '🗄️'],
        ['Activo hace', formatTime(process.uptime() * 1000), '⏱️'],
        ['Memoria', `${mem.toFixed(0)} MB / ${(os.totalmem() / 1024 / 1024 / 1024).toFixed(1)} GB`, '🧠']
      ],
      outro: 'LISTO PARA AYUDARTE'
    })

    // Edita el mensaje "Midiendo..." con el resultado; si no se puede editar, manda uno nuevo
    try {
      await sock.sendMessage(from, { text, edit: sent.key })
    } catch {
      await reply(text)
    }
  }
}
