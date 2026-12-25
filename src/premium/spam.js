// .spam <cantidad> [número]
// Requisitos: premium, chat privado y tener subbot vinculado.
// Sin número usa tu propio número (igual que antes). Con número, apunta a cualquier otro.
// El remitente siempre es tu subbot: al apuntar a otro número, le escribes desde TU número.
import { card, usage, denied } from '../../core/style.js'
import { sleep } from '../../core/utils.js'
import { subDeNumero, mismoNumero } from '../../core/subbots.js'

const MAX = 30
const PAUSA_MS = 1200
const ESPERA_MS = 5 * 60_000
const ultimo = new Map() // número del subbot -> momento del último uso

export default {
  name: 'spam',
  description: 'Spam de prueba desde tu subbot a tu número o a cualquier otro (premium + subbot)',
  premium: true,
  private: true,
  async run({ reply, args, phone, usedPrefix: p }) {
    const cantidad = Number(args[0])
    const crudo = args.slice(1).join('').replace(/\D/g, '')
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      return reply(usage('SPAM', `${p}spam <cantidad> [número]`, `${p}spam 10\n${p}spam 10 525512345678`))
    }
    if (!phone) return reply(denied('No puedo ver tu número, así que no puedo ubicar tu subbot'))
    if (cantidad > MAX) return reply(denied(`El máximo es ${MAX} mensajes`))

    const destino = crudo || phone.replace(/\D/g, '')
    const esPropio = mismoNumero(destino, phone)
    if (destino.length < 8) return reply(denied('Ese número no parece válido, usa el código de país sin +'))

    const sub = await subDeNumero(phone)
    if (!sub) return reply(denied(`Necesitas tu número vinculado como subbot (${p}code)`))
    if (!sub.enLinea || !sub.sock) return reply(denied('Tu subbot está desconectado, intenta en un momento'))

    const propio = `${sub.sock.user.id.split('@')[0].split(':')[0]}@s.whatsapp.net`
    const jid = esPropio ? propio : `${destino}@s.whatsapp.net`

    if (!esPropio) {
      try {
        const [info] = (await sub.sock.onWhatsApp(jid)) || []
        if (!info?.exists) return reply(denied('Ese número no tiene WhatsApp'))
      } catch { /* si el chequeo falla, seguimos igual */ }
    }

    const resta = (ultimo.get(sub.numero) || 0) + ESPERA_MS - Date.now()
    if (resta > 0) return reply(denied(`Espera ${Math.ceil(resta / 60_000)} min para volver a usarlo`))
    ultimo.set(sub.numero, Date.now())

    let enviados = 0
    try {
      while (enviados < cantidad) {
        enviados++
        await sub.sock.sendMessage(jid, { text: `💥 Spam ${enviados}/${cantidad}` })
        if (enviados < cantidad) await sleep(PAUSA_MS)
      }
    } catch {
      return reply(denied(`Se cortó la conexión de tu subbot (${enviados}/${cantidad} enviados)`))
    }
    await reply(card({ title: 'SPAM', icon: '💥', intro: `Listo, ${enviados} mensajes en ${esPropio ? 'tu propio chat' : '+' + destino}` }))
  }
}
