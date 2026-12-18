import mongoose from 'mongoose'
import { card } from '../../core/style.js'
import { getGroup, isSame, idsOf } from '../../core/utils.js'
import { jidNormalizedUser } from '../../core/baileys.js'
import { logger } from '../../core/logger.js'

// .report y .sug — cualquiera envía un reporte de error o una sugerencia. Los owners los ven y los quitan de la lista;
// borrar TODO (.sug limpiar confirmar) es solo de dueños. Se guardan en Mongo (colecciones "reportes" y "sugerencias").
// Copiado del sistema de Mambo y adaptado a Keke (JS + mongoose, tarjetas de core/style.js).

const MIN = 8
const MAX = 200
const ESPERA_MS = 60_000
const MAX_PENDIENTES = 5
const POR_PAGINA = 10
const VER = ['ver', 'lista', 'list']

const buzonSchema = () =>
  new mongoose.Schema({
    texto: String,
    nombre: String,
    numero: String,
    usuario: String,
    grupo: { type: String, default: null },
    fecha: { type: Number, default: () => Date.now() }
  })

const recortar = (t, max) => {
  const s = String(t || '').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}
const sinDispositivo = jid => String(jid || '').replace(/:\d+@/, '@')

// Si quien escribe llega como @lid, intenta sacar su número real mirando los participantes del grupo
async function numeroReal(sock, msg, sender, from) {
  let jid = sinDispositivo(sender)
  if (!jid.endsWith('@lid')) return jid
  const alt = [msg.key?.participantAlt, msg.key?.senderPn].filter(Boolean).map(j => sinDispositivo(jidNormalizedUser(j)))
  const directo = alt.find(j => j.endsWith('@s.whatsapp.net'))
  if (directo) return directo
  if (String(from).endsWith('@g.us')) {
    try {
      const meta = await getGroup(sock, from)
      const part = meta.participants.find(p => isSame(p, jid))
      const pn = part && idsOf(part).map(sinDispositivo).find(j => j.endsWith('@s.whatsapp.net'))
      if (pn) return pn
    } catch {}
  }
  return jid
}

function crearBuzon(b) {
  const Modelo = mongoose.models[b.modelo] || mongoose.model(b.modelo, buzonSchema(), b.coleccion)
  const esperas = new Map()
  const aviso = (texto, titulo = b.titulo) => card({ title: titulo, icon: b.emoji, lines: texto.split('\n').filter(Boolean) })
  const listar = () => Modelo.find({}).sort({ fecha: 1, _id: 1 }).lean()

  async function mostrarLista(reply, pagina) {
    const lista = await listar()
    if (!lista.length) return reply(aviso(b.vacio, b.plural))
    const paginas = Math.ceil(lista.length / POR_PAGINA)
    const actual = Math.min(Math.max(1, pagina), paginas)
    const desde = (actual - 1) * POR_PAGINA
    const trozo = lista.slice(desde, desde + POR_PAGINA)
    const cabecera = `${b.emoji} *${b.plural}* (${lista.length})${paginas > 1 ? ` · página ${actual}/${paginas}` : ''}`
    const filas = trozo.map((r, i) => `*${desde + i + 1}.* ${r.texto}\n> 👤 ${r.nombre} · 📱 ${r.numero}`)
    const pie = `> Para quitar uno: *.${b.comando} ${b.quitarAccion} <número>*${paginas > 1 ? `\n> Otra página: *.${b.comando} ver <página>*` : ''}`
    return reply([cabecera, '', ...filas, '', pie].join('\n'))
  }

  return {
    name: b.nombres[0],
    aliases: b.nombres.slice(1),
    description: b.descripcion,
    usage: b.uso,
    async run({ sock, from, sender, msg, args, text, reply, isOwner, isDueno }) {
      const primera = (args[0] || '').toLowerCase()
      const resto = args.slice(1)
      const soloNumeros = xs => xs.every(x => /^\d+$/.test(x))
      const soloOwners = () => reply(aviso(`Solo los owners pueden ver y eliminar los ${b.plural.toLowerCase()}.`))

      // ── ver lista ──
      if (VER.includes(primera) && soloNumeros(resto)) {
        if (!isOwner) return soloOwners()
        return mostrarLista(reply, Number(resto[0]) || 1)
      }

      // ── quitar uno ──
      if (b.quitar.includes(primera) && args.length <= 2 && soloNumeros(resto)) {
        if (!isOwner) return soloOwners()
        const numero = Number(resto[0])
        if (!numero) {
          return reply(aviso(`Indica el número de la lista.\n> Ejemplo: *.${b.comando} ${b.quitarAccion} 1*\n> Mira los números con *.${b.comando} ver*`))
        }
        const lista = await listar()
        const elegido = lista[numero - 1]
        if (!elegido) return reply(aviso(`No existe el número ${numero}. Ahora hay ${lista.length} en la lista.`))
        await Modelo.deleteOne({ _id: elegido._id })
        return reply(aviso(`✅ Marcado como resuelto (#${numero}) y eliminado de la lista.\n${recortar(elegido.texto, 200)}\n> Los números se recorren: vuelve a usar *.${b.comando} ver* antes de quitar otro.`))
      }

      // ── vaciar todo (solo dueños) ──
      if (primera === 'limpiar' && args.length <= 2 && (!resto[0] || resto[0].toLowerCase() === 'confirmar')) {
        if (!isDueno) return reply(aviso('Vaciar toda la lista es solo de dueños.'))
        if ((resto[0] || '').toLowerCase() !== 'confirmar') {
          return reply(aviso(`Esto borra TODOS los ${b.plural.toLowerCase()}. Si estás seguro usa *.${b.comando} limpiar confirmar*.`))
        }
        await Modelo.deleteMany({})
        return reply(aviso(`Se borraron todos los ${b.plural.toLowerCase()}.`))
      }

      // ── enviar uno (público) ──
      const contenido = text.replace(/\s+/g, ' ').trim()
      if (!contenido) {
        return reply(aviso(`${b.pedir}\n> Uso: *.${b.comando} ${b.uso}*\n> Ejemplo: *.${b.comando} ${b.ejemplo}*${isOwner ? `\n> Owners: *.${b.comando} ver* · *.${b.comando} ${b.quitarAccion} <número>*` : ''}`))
      }
      if (contenido.length < MIN) return reply(aviso(`Explica un poco más (mínimo ${MIN} caracteres) para poder revisarlo.`))
      if (contenido.length > MAX) return reply(aviso(`Es muy largo (${contenido.length} caracteres). Máximo ${MAX}.`))

      const jid = await numeroReal(sock, msg, sender, from)
      const digitos = jid.split('@')[0]
      const conNumero = jid.endsWith('@s.whatsapp.net')
      const numero = conNumero ? `+${digitos}` : `Sin número (ID ${digitos})`

      const falta = ESPERA_MS - (Date.now() - (esperas.get(sender) || 0))
      if (falta > 0) return reply(aviso(`Espera ${Math.ceil(falta / 1000)}s antes de enviar otro.`))
      esperas.set(sender, Date.now())
      if (esperas.size > 800) esperas.delete(esperas.keys().next().value)

      try {
        const lista = await listar()
        const mios = lista.filter(r => r.usuario === jid || r.numero === numero)
        if (mios.length >= MAX_PENDIENTES) {
          esperas.delete(sender)
          return reply(aviso(`Ya tienes ${MAX_PENDIENTES} pendientes. Espera a que los revisen para enviar más.`))
        }
        if (mios.some(r => String(r.texto).toLowerCase() === contenido.toLowerCase())) {
          esperas.delete(sender)
          return reply(aviso('Ya enviaste exactamente eso y sigue pendiente.'))
        }
        await Modelo.create({
          texto: contenido,
          nombre: recortar(String(msg?.pushName || 'Sin nombre').replace(/\s+/g, ' '), 40),
          numero,
          usuario: jid,
          grupo: String(from).endsWith('@g.us') ? from : null,
          fecha: Date.now()
        })
        return reply(aviso(`${b.enviado}\n${recortar(contenido, 200)}\n> Se guardó junto con ${conNumero ? 'tu número' : 'tu ID de WhatsApp'} para que un owner sepa quién lo envió.`, `${b.titulo} ENVIADO`))
      } catch (err) {
        esperas.delete(sender)
        logger.warn(err, `[${b.comando}] No se pudo guardar`)
        return reply(aviso('No fue posible guardarlo ahora. Intenta de nuevo en un momento.'))
      }
    }
  }
}

export default [
  crearBuzon({
    modelo: 'Reporte', coleccion: 'reportes', emoji: '🐞', titulo: 'REPORTE', plural: 'REPORTES', comando: 'report',
    nombres: ['report', 'reports', 'reportes'], quitar: ['arreglado', 'listo', 'eliminar', 'borrar', 'quitar'], quitarAccion: 'arreglado',
    descripcion: 'Reporta un error del bot o de un comando (owners: ver y quitar reportes)',
    uso: '<el error que encontraste>', ejemplo: 'el .tt no descarga videos de TikTok',
    pedir: 'Cuéntame qué falla en el bot o en un comando, con el nombre del comando y qué pasó.',
    vacio: 'No hay reportes pendientes.', enviado: 'Gracias, tu reporte quedó registrado y un owner lo va a revisar.'
  }),
  crearBuzon({
    modelo: 'Sugerencia', coleccion: 'sugerencias', emoji: '💡', titulo: 'SUGERENCIA', plural: 'SUGERENCIAS', comando: 'sug',
    nombres: ['sug', 'sugs', 'sugerir', 'sugerencia', 'sugerencias'], quitar: ['listo', 'arreglado', 'eliminar', 'borrar', 'quitar'], quitarAccion: 'listo',
    descripcion: 'Sugiere un comando o función nueva (owners: ver y quitar sugerencias)',
    uso: '<tu idea>', ejemplo: 'un comando para ver el clima',
    pedir: 'Cuéntame qué comando o función nueva te gustaría que tuviera el bot.',
    vacio: 'No hay sugerencias pendientes.', enviado: 'Gracias, tu sugerencia quedó registrada y un owner la va a revisar.'
  })
]
