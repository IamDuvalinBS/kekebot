// .spam <cantidad> <número>
// Requisitos: premium, chat privado, tener subbot vinculado, y el número SOLO puede ser el tuyo.
// Los mensajes salen de tu propio subbot hacia tu propio chat: nunca le llegan a otra persona.
import { card, usage, denied } from '../../core/style.js'
import { sleep } from '../../core/utils.js'
import { subDeNumero, mismoNumero } from '../../core/subbots.js'

const MAX = 30
const PAUSA_MS = 1200
const ESPERA_MS = 5 * 60_000
const ultimo = new Map() // número -> momento del último uso

export default {
  name: 'spam',
  description: 'Spam de prueba a tu propio número (premium + subbot)',
  premium: true,
  private: true,
  async run({ reply, args, phone, usedPrefix: p }) {
    const cantidad = Number(args[0])
    const destino = args.slice(1).join('').replace(/\D/g, '')
    if (!Number.isInteger(cantidad) || cantidad < 1 || !destino) {
      return reply(usage('SPAM', `${p}spam <cantidad> <tu número>`, `${p}spam 10 525512345678`))
    }
    if (!phone) return reply(denied('No puedo ver tu número, así que no puedo confirmar que es tuyo'))
    if (!mismoNumero(destino, phone)) return reply(denied('Solo puedes usarlo con tu propio número'))
    if (cantidad > MAX) return reply(denied(`El máximo es ${MAX} mensajes`))

    const sub = await subDeNumero(phone)
    if (!sub) return reply(denied(`Necesitas tu número vinculado como subbot (${p}code)`))
    if (!sub.enLinea || !sub.sock) return reply(denied('Tu subbot está desconectado, intenta en un momento'))

    const resta = (ultimo.get(sub.numero) || 0) + ESPERA_MS - Date.now()
    if (resta > 0) return reply(denied(`Espera ${Math.ceil(resta / 60_000)} min para volver a usarlo`))
    ultimo.set(sub.numero, Date.now())

    const propio = `${sub.sock.user.id.split('@')[0].split(':')[0]}@s.whatsapp.net`
    let enviados = 0
    try {
      for (; enviados < cantidad; enviados++) {
        await sub.sock.sendMessage(propio, { text: `💥 Spam ${enviados + 1}/${cantidad}` })
        await sleep(PAUSA_MS)
      }
    } catch {
      return reply(denied(`Se cortó la conexión de tu subbot (${enviados}/${cantidad} enviados)`))
    }
    await reply(card({ title: 'SPAM', icon: '💥', intro: `Listo, ${enviados} mensajes en tu propio chat` }))
  }
}
