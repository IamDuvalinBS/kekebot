// Bienvenida y despedida (mismo diseño que Mambo).
//   .welcome / .goodbye  on | off | test | set <mensaje> | reset   (atajos: .setwelcome .testwelcome .setgoodbye .testbye)
// Los mensajes editables aceptan "broches": {usuario} {numero} {grupo} {miembros} {creacion} {link} {fecha} {bot}
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../../core/config.js'
import { card, t } from '../../core/style.js'
import { enviarProducto, enviarMenuConBotones } from '../../core/producto.js'
import { botonCanal } from '../../core/buttons.js'
import { getChat, updateChat } from '../../core/database.js'
import { getGroup, findParticipant, tag, norm } from '../../core/utils.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const FALLBACK_IMG = path.join(ROOT, 'photo', 'menu.jpg')
const LIMITE_PLANTILLA = 1000
const ON = ['on', 'activar', 'encender', 'prender', '1']
const OFF = ['off', 'desactivar', 'apagar', '0']
const hora = (d = new Date()) => d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: config.timezone })
const date = (d = new Date()) => d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: config.timezone })

// ───── Broches ─────
const BROCHES = [
  { clave: 'usuario', alias: ['user'], desc: 'menciona a la persona que entró o salió' },
  { clave: 'nombre', alias: ['name'], desc: 'nombre de WhatsApp de la persona (si no se conoce, su número)' },
  { clave: 'numero', alias: ['number'], desc: 'el número de la persona, sin mención' },
  { clave: 'grupo', alias: ['group', 'asunto'], desc: 'nombre del grupo' },
  { clave: 'miembros', alias: ['members', 'usuarios'], desc: 'cantidad de integrantes del grupo' },
  { clave: 'creacion', alias: ['creation', 'creado'], desc: 'fecha en que se creó el grupo' },
  { clave: 'link', alias: ['enlace'], desc: 'enlace de invitación del grupo' },
  { clave: 'fecha', alias: ['date', 'hoy'], desc: 'fecha de hoy' },
  { clave: 'hora', alias: ['time'], desc: 'hora actual' },
  { clave: 'bot', alias: [], desc: 'nombre del bot' }
]
const sinAcentos = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const CLAVE_DE = new Map(BROCHES.flatMap(b => [b.clave, ...b.alias].map(n => [n, b.clave])))
const claveDeBroche = t => CLAVE_DE.get(sinAcentos(t)) || null
const PATRON = /\{\s*([^{}\s]+)\s*\}/g
const textoBroches = () => BROCHES.map(b => `• *{${b.clave}}* › ${b.desc}`).join('\n')

function revisarBroches(plantilla) {
  const usados = new Set()
  const desconocidos = new Set()
  for (const m of plantilla.matchAll(PATRON)) {
    const clave = claveDeBroche(m[1])
    if (clave) usados.add(clave)
    else desconocidos.add(`{${m[1]}}`)
  }
  return { usados: [...usados], desconocidos: [...desconocidos] }
}

// Cambia cada broche por su valor; los que no existan se dejan tal cual para que se note el error al probar
const fill = (plantilla, v) =>
  plantilla.replace(PATRON, (todo, nombre) => {
    const k = claveDeBroche(nombre)
    return k && v[k] != null ? String(v[k]) : todo
  })

// ───── Mensajes por defecto (estilo Keke) ─────
const FRASES_DESPEDIDA = [
  'Un kekito se fue a buscar su propia galleta.',
  'Alguien tomó su mochila y salió por la puerta del grupo.',
  'Un kekito decidió seguir su camino. ¡Buen viaje!',
  'Se fue sin despedirse, pero igual lo vamos a extrañar.'
]

function defaultText(kind, v) {
  const info = [
    `> ${t('Nombre')} » ${v.nombre}`,
    `> ${t('User')} » ${v.usuario}`,
    `> ${t('Grupo')} » ${v.grupo}`,
    `> ${t(kind === 'welcome' ? 'Miembro' : 'Miembros')} » ${v.miembros}`,
    `> ${t('Time')} » ${v.fecha} ${v.hora}`
  ]
  if (kind === 'welcome') {
    const out = [`${t('BIENVENIDO/A')} ✰`, '', `「✿」${t('¡Un nuevo kekito llegó!')}`, '', ...info, '', '.✦ ݁˖', t('Te damos 1 keke de bienvenida') + ' 🍪', t('Disfruta tu estancia aquí')]
    if (v.link !== 'No disponible') out.push('', `👥 ${t('Link del grupo')}`, `➜ ${v.link}`)
    out.push('', `${t(config.botName.toUpperCase())} 💚`)
    return out.join('\n')
  }
  const frase = FRASES_DESPEDIDA[Math.floor(Math.random() * FRASES_DESPEDIDA.length)]
  return [`${t('DESPEDIDA')} ✰`, '', `「✿」${t('Un kekito se fue...')}`, '', ...info, '', '.✦ ݁˖', t(frase) + ' 😿', t('Las puertas siempre están abiertas'), '', `${t(config.botName.toUpperCase())} 💚`].join('\n')
}

async function inviteLink(sock, group) {
  try {
    const code = await sock.groupInviteCode(group)
    return code ? `https://chat.whatsapp.com/${code}` : null
  } catch {
    return null // el bot no es admin
  }
}

async function send(sock, group, user, ids, kind, name = '') {
  const chat = await getChat(group)
  const template = kind === 'welcome' ? chat.welcomeText : chat.goodbyeText
  const meta = await getGroup(sock, group).catch(() => null)
  if (kind === 'welcome' && !meta) return
  // El enlace solo se pide si el mensaje lo usa (o si es la bienvenida por defecto, que siempre lo muestra)
  const needsLink = template ? revisarBroches(template).usados.includes('link') : kind === 'welcome'
  const v = {
    usuario: tag(user),
    nombre: name || tag(user).slice(1),
    numero: tag(user).slice(1),
    grupo: meta?.subject || 'este grupo',
    miembros: meta?.participants?.length ?? 'No disponible',
    creacion: meta?.creation ? date(new Date(meta.creation * 1000)) : 'No disponible',
    link: needsLink ? (await inviteLink(sock, group)) || config.links.group || 'No disponible' : 'No disponible',
    fecha: date(),
    hora: hora(),
    bot: config.botName || 'Bot'
  }
  const text = template ? fill(template, v) : defaultText(kind, v)
  const mentions = [user]

  // Foto de perfil de la persona (si no tiene, la del menú)
  let foto = null
  for (const id of [...new Set([user, ...ids])]) {
    try {
      const url = await sock.profilePictureUrl(id, 'image')
      if (!url) continue
      const res = await fetch(url)
      if (res.ok) { foto = Buffer.from(await res.arrayBuffer()); break }
    } catch { /* siguiente */ }
  }
  if (!foto && fs.existsSync(FALLBACK_IMG)) foto = fs.readFileSync(FALLBACK_IMG)

  // Tarjeta como la del menú (foto de la persona + texto) con el botón "Mensaje" que abre el canal oficial
  if (foto) {
    const botones = botonCanal('💬 Mensaje')
    if (botones.length && await enviarMenuConBotones(sock, group, { texto: text, foto, footer: config.botName, mentions, botones })) return
    const titulo = `${config.botName.toUpperCase()}\n${config.signature}`
    if (await enviarProducto(sock, group, { imagen: foto, titulo, descripcion: config.signature, texto: text, mentions, enlace: config.links.channel || '' })) return
  }
  const attempts = [foto && { image: foto, caption: text, mentions }, { text, mentions }]
  for (const content of attempts.filter(Boolean)) {
    try {
      await sock.sendMessage(group, content)
      break
    } catch { /* respaldo */ }
  }
}

const KINDS = {
  welcome: {
    name: 'welcome', aliases: ['bienvenida', 'setwelcome', 'testwelcome'], icon: '🏰', title: 'WELCOME', flag: 'welcome', tpl: 'welcomeText',
    nombre: 'mensaje de bienvenida', guardado: 'BIENVENIDA ACTUALIZADA', prueba: 'testwelcome',
    on: ['BIENVENIDA ACTIVADA', 'Daré la bienvenida a cada nuevo integrante del grupo'],
    off: ['BIENVENIDA DESACTIVADA', 'Ya no daré la bienvenida a los nuevos integrantes'],
    ejemplo: 'Hola {usuario} bienvenido al {grupo}, ahora formas parte de {miembros} amiguitos. El grupo fue creado {creacion}\n\nComparte el link del grupo:\n{link}'
  },
  goodbye: {
    name: 'goodbye', aliases: ['despedida', 'setgoodbye', 'setbye', 'testbye'], icon: '🪺', title: 'GOODBYE', flag: 'goodbye', tpl: 'goodbyeText',
    nombre: 'mensaje de despedida', guardado: 'DESPEDIDA ACTUALIZADA', prueba: 'testbye',
    on: ['DESPEDIDA ACTIVADA', 'Enviaré un mensaje cuando un integrante abandone el grupo'],
    off: ['DESPEDIDA DESACTIVADA', 'Ya no enviaré mensaje cuando alguien abandone el grupo'],
    ejemplo: 'Adiós {usuario}, te fuiste del {grupo}. Ahora quedamos {miembros} integrantes.'
  }
}

function command(kind) {
  const k = KINDS[kind]
  return {
    name: k.name,
    aliases: k.aliases,
    description: `Activar, probar o editar la ${kind === 'welcome' ? 'bienvenida' : 'despedida'}`,
    group: true,
    admin: true,
    async run({ sock, from, sender, msg, body, command: used, args, chat, reply, usedPrefix: p }) {
      const say = intro => reply(card({ title: k.title, icon: k.icon, intro }))
      // Los atajos (.setwelcome, .testbye...) funcionan como el subcomando equivalente
      const shortcut = used.startsWith('set') ? 'set' : used.startsWith('test') ? 'test' : null
      const sub = shortcut || (args[0] || '').toLowerCase()
      const text = body.replace(new RegExp(`^(\\S+\\s*){${shortcut ? 1 : 2}}`), '').trim() // conserva saltos de línea

      if (ON.includes(sub) || OFF.includes(sub)) {
        const turnOn = ON.includes(sub)
        if (turnOn === !!chat?.[k.flag]) return say(`Ya estaba ${turnOn ? 'activada' : 'desactivada'}`)
        await updateChat(from, { $set: { [k.flag]: turnOn } })
        const [title, intro] = turnOn ? k.on : k.off
        return reply(
          card({
            title, icon: k.icon, intro,
            fields: [['Responsable', tag(sender), '👮']],
            lines: turnOn ? [`Personaliza con ${p}${k.aliases.find(a => a.startsWith('set'))}`, `Prueba con ${p}${k.prueba}`] : [`Actívala con ${p}${k.name} on`],
            outro: 'SOLO ADMINS'
          }),
          { mentions: [sender] }
        )
      }

      if (sub === 'test') {
        const meta = await getGroup(sock, from)
        const me = findParticipant(meta, sender)
        const ids = me ? [me.id, me.lid, me.phoneNumber].filter(Boolean) : [sender]
        return send(sock, from, sender, ids, kind, msg.pushName || '')
      }

      if (sub === 'reset' || (sub === 'set' && text.toLowerCase() === 'reset')) {
        await updateChat(from, { $unset: { [k.tpl]: 1 } })
        return say(`Se restableció el ${k.nombre} predeterminado`)
      }

      if (sub === 'set') {
        const actual = chat?.[k.tpl]
        const cmd = `${p}${shortcut ? used : `${k.name} set`}`
        if (!text) {
          return reply(
            card({
              title: shortcut ? used.toUpperCase() : `${k.title} SET`, icon: k.icon,
              intro: actual ? 'Este es el mensaje guardado ahora:' : `Ahora mismo se usa el ${k.nombre} predeterminado`,
              lines: [
                ...(actual ? [actual, ''] : []),
                '*Broches disponibles* (usa solo los que quieras):', textoBroches(), '',
                '*Ejemplo:*', k.ejemplo, '',
                `Escribe ${cmd} <mensaje> para guardarlo`, `Usa ${cmd} reset para volver al predeterminado`
              ],
              outro: 'SOLO ADMINS'
            })
          )
        }
        if (text.length > LIMITE_PLANTILLA) return say(`El mensaje supera el máximo permitido (${text.length} de ${LIMITE_PLANTILLA} caracteres)`)
        const { usados, desconocidos } = revisarBroches(text)
        await updateChat(from, { $set: { [k.tpl]: text } })
        const lines = [text, '', `Broches usados: ${usados.length ? usados.map(c => `{${c}}`).join(' ') : 'ninguno (texto fijo)'}`]
        if (desconocidos.length) lines.push(`⚠️ Broches no reconocidos: ${desconocidos.join(' ')} (se enviarán tal cual)`)
        lines.push(`Pruébalo con ${p}${k.prueba}`, `Recuerda activarlo con ${p}${k.name} on`)
        return reply(
          card({ title: k.guardado, icon: k.icon, intro: 'Mensaje guardado. Así quedó escrito:', fields: [['Responsable', tag(sender), '👮']], lines, outro: 'SOLO ADMINS' }),
          { mentions: [sender] }
        )
      }

      return reply(
        card({
          title: k.title, icon: k.icon,
          intro: `Estado actual: ${chat?.[k.flag] ? 'activada' : 'desactivada'}`,
          lines: [`${p}${k.name} on / off → activar o desactivar`, `${p}${k.name} test → probar con tu usuario`, `${p}${k.name} set <mensaje> → personalizar`, `${p}${k.name} reset → volver al predeterminado`],
          outro: 'SOLO ADMINS'
        })
      )
    }
  }
}

// Entradas y salidas del grupo (lo llama core/connection.js)
const events = {
  async groupUpdate(sock, u) {
    const joined = u.action === 'add'
    const left = u.action === 'remove' || u.action === 'leave'
    if (!joined && !left) return
    const chat = await getChat(u.id)
    if (chat.botOff || (joined && !chat.welcome) || (left && !chat.goodbye)) return
    for (const raw of (u.participants || []).slice(0, 5)) {
      let p = raw
      if (typeof p === 'string') p = { id: p }
      const user = p.phoneNumber || p.jid || p.id
      if (!user) continue
      const ids = [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean)
      if (joined && chat.banned?.length && ids.some(i => chat.banned.includes(norm(i)))) continue // ya lo saca el ban
      try {
        await send(sock, u.id, user, ids, joined ? 'welcome' : 'goodbye', p.notify || p.name || '')
      } catch (err) {
        console.log(`[${joined ? 'welcome' : 'goodbye'}] ${u.id}:`, err.message)
      }
    }
  }
}

export default [command('welcome'), command('goodbye'), events]
