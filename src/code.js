// Comandos de subbots. El motor está en core/subbots.js
import { card, usage, denied } from '../../core/style.js'
import { cooldownLeft, setCooldown } from '../../core/economy.js'
import { getTarget } from '../../core/utils.js'
import {
  solicitarCodigo, quitarSubbot, duenoDeSub, estadoSubbots, puedeUsarCode, permitidosCode, permitirCode,
  quitarPermisoCode, canonico, soloDigitos, mismoNumero, esNumeroValido
} from '../../core/subbots.js'

const aviso = text => card({ title: 'SUBBOT', icon: '⚠️', intro: text })

const ERRORES = {
  ya_existe: 'Este número ya tiene un subbot. Usa .stopsub si quieres eliminarlo',
  limite: 'Se alcanzó el límite de subbots activos, intenta más tarde',
  ram: 'El servidor está al límite de memoria, intenta en unos minutos'
}

const code = {
  name: 'code',
  aliases: ['subbot'],
  description: 'Convierte tu número en subbot',
  async run({ sock, from, sender, ids, phone, text, msg, reply, isOwner, user, usedPrefix: p }) {
    if (!(await puedeUsarCode(ids, isOwner))) return reply(denied(`Por ahora ${p}code es solo para usuarios con permiso`))

    const argumento = soloDigitos(text) ? canonico(text) : ''
    if (phone && argumento && !mismoNumero(argumento, phone) && !isOwner) return reply(aviso('Solo puedes vincular tu propio número'))
    const numero = argumento || (phone && canonico(phone))
    if (!numero || !esNumeroValido(numero)) return reply(usage('CODE', `${p}code <tu número>`, `${p}code 525512345678`))

    const espera = cooldownLeft(user, 'code')
    if (espera > 0) return reply(aviso(`Espera ${Math.ceil(espera / 1000)} segundos antes de pedir otro código`))
    setCooldown(user, 'code', 30_000)
    await user.save()

    let pedido, codigo
    try {
      pedido = await solicitarCodigo(numero, sender)
      codigo = await pedido.codigo
    } catch (err) {
      setCooldown(user, 'code', 0)
      await user.save()
      return reply(aviso(ERRORES[err.message] || 'No se pudo generar el código. Revisa el número e intenta otra vez'))
    }

    const texto = card({
      title: 'CODE - VINCULACIÓN',
      icon: '✨',
      intro: 'Conecta tu número como subbot',
      lines: [
        'Abre WhatsApp y toca *⋮*',
        'Entra a *Dispositivos vinculados*',
        'Toca *Vincular dispositivo* › *Vincular con el número de teléfono*',
        'Pega el código',
        '',
        `🔑 *Código:* \`\`\`${codigo}\`\`\``
      ],
      outro: 'EL CÓDIGO VENCE EN 2 MINUTOS'
    })
    await sock.sendMessage(from, { text: texto }, { quoted: msg })

    pedido.conectado.then(ok => {
      if (ok === null) return
      const final = ok
        ? `✅ Tu subbot quedó conectado. Para eliminarlo usa *${p}stopsub*.`
        : `⚠️ No se completó la vinculación. Usa *${p}code* para intentarlo otra vez.`
      return sock.sendMessage(from, { text: final })
    }).catch(() => {})
  }
}

const stopsub = {
  name: 'stopsub',
  aliases: ['delsub'],
  description: 'Elimina tu subbot',
  async run({ ids, phone, text, reply, isOwner, usedPrefix: p }) {
    const argumento = soloDigitos(text) ? canonico(text) : ''
    const numero = argumento || (phone && canonico(phone))
    if (!numero) return reply(usage('STOPSUB', `${p}stopsub <tu número>`, `${p}stopsub 525512345678`))

    // Solo lo borra su propio número, quien lo vinculó o un owner
    const propio = phone && mismoNumero(numero, phone)
    if (!isOwner && !propio && !ids.includes(await duenoDeSub(numero))) return reply(aviso('Solo puedes eliminar tu propio subbot'))

    await reply('🗑️ Eliminando el subbot y cerrando su sesión...')
    if (!(await quitarSubbot(numero, { cerrarSesion: true }))) return reply(aviso('No hay ningún subbot en ese número'))
    await reply('✅ Subbot eliminado.').catch(() => {})
  }
}

const subs = {
  name: 'subs',
  aliases: ['subbots'],
  description: 'Lista de subbots y memoria',
  owner: true,
  async run({ reply }) {
    const { limite, principal, lista } = estadoSubbots()
    const mb = n => `${(n / 1_048_576).toFixed(0)} MB`
    await reply(card({
      title: 'SUBBOTS',
      icon: '🤖',
      fields: [['Principal', principal ? `+${principal}` : 'no disponible', '👑'], ['Activos', `${lista.length}/${limite}`, '🤖'], ['Memoria', mb(process.memoryUsage().rss), '🧠']],
      lines: lista.map(s => `• ${s.numero} › ${s.vinculando ? 'vinculando' : s.enLinea ? 'en línea' : `reconectando (${s.reintentos})`}`)
    }))
  }
}

const permiso = (name, description) => ({
  name,
  description,
  owner: true,
  async run({ msg, args, reply, usedPrefix: p }) {
    if (name === 'listacode') {
      const lista = await permitidosCode()
      return reply(card({ title: 'PERMISO .CODE', icon: '🔑', lines: lista.length ? lista.map(x => `• +${x.split('@')[0]}`) : ['Nadie tiene permiso extra'] }))
    }
    const objetivo = getTarget(msg, args)
    if (!objetivo) return reply(usage(name.toUpperCase(), `${p}${name} <@usuario | número>`, `${p}${name} 525512345678`))
    const id = objetivo.endsWith('@lid') ? objetivo : `${canonico(objetivo)}@s.whatsapp.net`
    const hecho = name === 'permitircode' ? await permitirCode(id) : await quitarPermisoCode(id)
    await reply(aviso(hecho ? 'Listo' : 'No hubo cambios'))
  }
})

export default [
  code, stopsub, subs,
  permiso('permitircode', 'Da permiso para usar .code'),
  permiso('quitarcode', 'Quita el permiso de .code'),
  permiso('listacode', 'Lista quién tiene permiso de .code')
]
