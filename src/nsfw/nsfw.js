// NSFW todo en uno: reacciones (.lewd, .neko...) + .nsfw (on/off/list/cat/r) + caché en disco.
// Para agregar una reacción: copia un bloque de COMMANDS. Un solo archivo, sin carpetas extra.
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import axios from 'axios'
import { card, usage, cooldownCard } from '../../core/style.js'
import { updateChat } from '../../core/database.js'
import { getGroup, findParticipant, getTarget, tag, pick } from '../../core/utils.js'
import { cooldownLeft, setCooldown } from '../../core/economy.js'

const execFileAsync = promisify(execFile)

// ═════════ AJUSTES ═════════
const COOLDOWN_MS = 12_000
const CACHE_DIR = path.resolve('./cache/nsfw')
const CACHE_TTL = 7 * 24 * 60 * 60_000 // 7 días
const CACHE_MAX = 400 // archivos por comando
const FETCH_TIMEOUT = 8_000
const UA = 'Mozilla/5.0 (compatible; KekeBot/1.0)'

// ═════════ PROVEEDORES (cada uno devuelve una URL) ═════════
// axios + IPv4: en Termux el fetch nativo de Node suele fallar por DNS/IPv6
async function getJson(url) {
  const { data } = await axios.get(url, { headers: { 'user-agent': UA, accept: 'application/json' }, timeout: FETCH_TIMEOUT, family: 4 })
  return data
}

const purrbot = (endpoint, format = 'gif') => async () => {
  const d = await getJson(`https://purrbot.site/api/img/nsfw/${endpoint}/${format}`)
  if (!d?.link) throw new Error(`purrbot/${endpoint}: respuesta vacía`)
  return d.link
}
const nekosBest = endpoint => async () => {
  const url = (await getJson(`https://nekos.best/api/v2/${endpoint}`))?.results?.[0]?.url
  if (!url) throw new Error(`nekos.best/${endpoint}: respuesta vacía`)
  return url
}
const waifuPics = type => async () => {
  const d = await getJson(`https://waifu.pics/api/nsfw/${type}`)
  if (!d?.url) throw new Error(`waifu.pics/${type}: respuesta vacía`)
  return d.url
}

const nekobot = type => async () => {
  const d = await getJson(`https://nekobot.xyz/api/image?type=${type}`)
  if (!d?.success || !d?.message) throw new Error(`nekobot/${type}: respuesta vacía`)
  return d.message
}
const waifuIm = tag => async () => {
  const url = (await getJson(`https://api.waifu.im/search?included_tags=${tag}&is_nsfw=true`))?.images?.[0]?.url
  if (!url) throw new Error(`waifu.im/${tag}: respuesta vacía`)
  return url
}

// Prueba los proveedores en orden aleatorio hasta que uno responda
async function resolveUrl(providers) {
  const errores = []
  for (const p of [...providers].sort(() => Math.random() - 0.5)) {
    try { return await p() } catch (e) { errores.push(e.message) }
  }
  throw new Error(`Proveedores agotados: ${errores.join(' | ')}`)
}

// ═════════ CATÁLOGO ═════════
const CATEGORIES = ['pareja', 'solo', 'personajes', 'duos']
const CATEGORY_LABEL = {
  pareja: '🤝 Interacción con otra persona',
  solo: '🙋 Un solo sujeto',
  personajes: '🎴 Personajes',
  duos: '💞 Parejas del mismo sexo'
}

// templates.solo → sin objetivo | templates.duo → con objetivo ({target})
const COMMANDS = [
  { name: 'lewd', aliases: ['pervertido', 'pervertida'], emoji: '😏', category: 'pareja', requiresTarget: true,
    templates: { solo: 'se puso *lewd* 😏', duo: 'le está dedicando un *lewd* a *{target}* 😏' }, providers: [purrbot('lewd'), waifuIm('ero')] },
  { name: 'ero', aliases: ['eroge'], emoji: '🔞', category: 'pareja', requiresTarget: true,
    templates: { solo: 'entró en modo *ero* 🔞', duo: 'le puso cara de *ero* a *{target}* 🔞' }, providers: [purrbot('ero'), waifuIm('ero'), nekobot('hentai')] },
  { name: 'blowjob', aliases: ['mamada'], emoji: '💦', category: 'pareja', requiresTarget: true, // .bj es el blackjack
    templates: { solo: 'está en un *blowjob* 💦', duo: 'le está haciendo un *blowjob* a *{target}* 💦' }, providers: [purrbot('blowjob'), waifuPics('blowjob'), waifuIm('oral')] },
  { name: 'anal', aliases: [], emoji: '🍑', category: 'pareja', requiresTarget: true,
    templates: { solo: 'va por la puerta de atrás 🍑', duo: 'se la está metiendo a *{target}* por el *anal* 🍑' }, providers: [purrbot('anal'), nekobot('anal')] },
  { name: 'spank', aliases: ['nalgada'], emoji: '👋', category: 'pareja', requiresTarget: true,
    templates: { solo: 'está repartiendo *nalgadas* 👋', duo: 'le da una *nalgada* a *{target}* 👋' }, providers: [purrbot('spank'), nekobot('ass')] },
  { name: 'pussy', aliases: ['gatita'], emoji: '🐱', category: 'solo', requiresTarget: false,
    templates: { solo: 'muestra su *pussy* 🐱', duo: 'le enseña la *pussy* a *{target}* 🐱' }, providers: [purrbot('pussy'), nekobot('pussy')] },
  { name: 'cum', aliases: ['corrida', 'acabo'], emoji: '🥵', category: 'solo', requiresTarget: false,
    templates: { solo: 'se vino encima 🥵', duo: 'se vino sobre *{target}* 🥵' }, providers: [purrbot('cum')] },
  { name: 'solo', aliases: ['masturbarse'], emoji: '🫦', category: 'solo', requiresTarget: false,
    templates: { solo: 'se está tocando a solas 🫦', duo: 'se toca pensando en *{target}* 🫦' }, providers: [purrbot('solo')] },
  { name: 'neko', aliases: ['nekito'], emoji: '😽', category: 'personajes', requiresTarget: false,
    templates: { solo: 'manda una *neko* 😽', duo: 'le manda una *neko* a *{target}* 😽' }, providers: [waifuPics('neko'), nekosBest('neko')] },
  { name: 'nwaifu', aliases: ['husbando'], emoji: '💞', category: 'personajes', requiresTarget: false, // .waifu es alias de .rw
    templates: { solo: 'manda una *waifu* 💞', duo: 'le dedica una *waifu* a *{target}* 💞' }, providers: [waifuPics('waifu'), nekosBest('husbando')] },
  { name: 'trap', aliases: ['traps'], emoji: '🌸', category: 'personajes', requiresTarget: false,
    templates: { solo: 'manda un *trap* 🌸', duo: 'le manda un *trap* a *{target}* 🌸' }, providers: [waifuPics('trap')] },
  { name: 'yaoi', aliases: [], emoji: '👨‍❤️‍👨', category: 'duos', requiresTarget: true,
    templates: { solo: 'está en modo *yaoi* 👨‍❤️‍👨', duo: 'se enreda con *{target}* 👨‍❤️‍👨' }, providers: [purrbot('yaoi'), nekobot('yaoi')] },
  { name: 'yuri', aliases: [], emoji: '👩‍❤️‍👩', category: 'duos', requiresTarget: true,
    templates: { solo: 'está en modo *yuri* 👩‍❤️‍👩', duo: 'se enreda con *{target}* 👩‍❤️‍👩' }, providers: [purrbot('yuri')] }
]

const BY_KEY = new Map()
for (const c of COMMANDS) for (const k of [c.name, ...c.aliases]) BY_KEY.set(k, c)
const findCommand = raw => BY_KEY.get(String(raw).toLowerCase().trim())
const byCategory = cat => COMMANDS.filter(c => c.category === cat)
const isCategory = raw => CATEGORIES.includes(String(raw).toLowerCase())

// ═════════ CACHÉ EN DISCO (cache/nsfw/<comando>/) ═════════
const MIME = { gif: 'image/gif', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', jpg: 'image/jpeg' }

// Mira los primeros bytes para saber qué archivo es de verdad
function sniff(buf) {
  if (buf.length < 16) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg'
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  const head = buf.subarray(0, 6).toString('ascii')
  if (head === 'GIF87a' || head === 'GIF89a') return 'gif'
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp'
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return 'mp4'
  return null
}

const describe = (file, ext) => ({ value: file, mimetype: MIME[ext] || 'image/jpeg', isGif: ext === 'gif' || ext === 'mp4' })

async function readCached(name) {
  const dir = path.join(CACHE_DIR, name)
  let files
  try { files = await fs.readdir(dir) } catch { return null }
  const valid = []
  for (const f of files) {
    const full = path.join(dir, f)
    try {
      const st = await fs.stat(full)
      if (Date.now() - st.mtimeMs <= CACHE_TTL) valid.push(full)
      else await fs.unlink(full).catch(() => {})
    } catch {}
  }
  if (!valid.length) return null
  const file = pick(valid)
  return describe(file, path.extname(file).slice(1).toLowerCase())
}

async function prune(dir) {
  const files = await fs.readdir(dir).catch(() => [])
  if (files.length <= CACHE_MAX) return
  const stats = (await Promise.all(files.map(async f => {
    const full = path.join(dir, f)
    const st = await fs.stat(full).catch(() => null)
    return st ? { full, mtime: st.mtimeMs } : null
  }))).filter(Boolean).sort((a, b) => a.mtime - b.mtime)
  for (const s of stats.slice(0, stats.length - CACHE_MAX)) await fs.unlink(s.full).catch(() => {})
}

// WhatsApp solo reproduce bien los "gif" si son MP4. Sin ffmpeg se deja el .gif tal cual.
async function gifToMp4(file) {
  const out = file.replace(/\.gif$/i, '.mp4')
  try {
    await execFileAsync('ffmpeg', ['-y', '-i', file, '-movflags', 'faststart', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', out], { timeout: 60_000, killSignal: 'SIGKILL' })
    if ((await fs.stat(out)).size < 2048) throw new Error('mp4 vacío')
    await fs.unlink(file).catch(() => {})
    return out
  } catch {
    await fs.unlink(out).catch(() => {})
    return null
  }
}

async function storeMedia(name, url) {
  const fallback = { value: url, mimetype: 'image/gif', isGif: true } // si algo falla, se manda la URL directa
  try {
    const res = await axios.get(url, { responseType: 'arraybuffer', headers: { 'user-agent': UA }, timeout: 15_000, family: 4, maxContentLength: 30 * 1024 * 1024 })
    const buf = Buffer.from(res.data)
    const ext = sniff(buf)
    if (!ext) return fallback

    const dir = path.join(CACHE_DIR, name)
    await fs.mkdir(dir, { recursive: true })
    let file = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`)
    await fs.writeFile(file, buf)

    let finalExt = ext
    if (ext === 'gif') {
      const mp4 = await gifToMp4(file)
      if (mp4) { file = mp4; finalExt = 'mp4' }
    }
    await prune(dir)
    return describe(file, finalExt)
  } catch {
    return fallback
  }
}

async function getMedia(cmd) {
  return (await readCached(cmd.name)) || storeMedia(cmd.name, await resolveUrl(cmd.providers))
}

// Llena la caché de todos los comandos. Actívalo con NSFW_WARM=1 (una sola vez por arranque)
async function warmCache() {
  for (const cmd of COMMANDS) {
    try { await storeMedia(cmd.name, await resolveUrl(cmd.providers)) } catch {}
  }
}
if (process.env.NSFW_WARM === '1' && !globalThis.__nsfwWarm) {
  globalThis.__nsfwWarm = true
  void warmCache()
}

// ═════════ EJECUCIÓN DE UNA REACCIÓN ═════════
// En grupos hace falta que un admin lo active con .nsfw on. En privado siempre está activo.
const enabled = ({ isGroup, chat }) => !isGroup || Boolean(chat?.nsfw)
const plain = s => s.replace(/\*/g, '')

async function ejecutar(ctx, cmd, { silentIfOff = false } = {}) {
  const { msg, args, sender, user, reply, usedPrefix: p } = ctx

  if (!enabled(ctx)) {
    if (silentIfOff) return
    return reply(card({
      title: 'NSFW', icon: '🔞', intro: 'Las reacciones NSFW están desactivadas en este grupo',
      fields: [['Un admin puede activarlas', `${p}nsfw on`, '💡']], outro: 'SOLO ADMINS'
    }))
  }

  const key = `nsfw:${cmd.name}`
  const left = cooldownLeft(user, key)
  if (left) return reply(cooldownCard(cmd.name.toUpperCase(), left, '¡Con calma!'))

  const target = getTarget(msg, args)
  if (cmd.requiresTarget && !target) {
    return reply(usage(cmd.name.toUpperCase(), `${p}${cmd.name} @usuario`, `${p}${cmd.name} @usuario (o responde a su mensaje)`))
  }

  let media
  try {
    media = await getMedia(cmd)
  } catch (err) {
    console.error(`[nsfw:${cmd.name}]`, err.message)
    return reply(card({
      title: cmd.name.toUpperCase(), icon: '❌', intro: 'No pude obtener la reacción, intenta de nuevo',
      ...(ctx.isOwner ? { fields: [['Motivo (solo owner)', String(err.message).slice(0, 300), '🛠️']] } : {})
    }))
  }

  const template = plain(target ? cmd.templates.duo : cmd.templates.solo).replace('{target}', target ? tag(target) : 'alguien')
  const caption = card({ title: cmd.name.toUpperCase(), icon: cmd.emoji, intro: `${tag(sender)} ${template}` })
  const mentions = [sender, ...(target ? [target] : [])]

  setCooldown(user, key, COOLDOWN_MS)
  await user.save()

  const source = { url: media.value }
  try {
    if (media.mimetype.startsWith('video/') || media.isGif) {
      await reply({ video: source, gifPlayback: true, mimetype: 'video/mp4', caption }, { mentions })
    } else {
      await reply({ image: source, caption }, { mentions })
    }
  } catch (err) {
    // Último recurso: si el video falló (p. ej. .gif sin ffmpeg), intenta como imagen y luego como texto
    console.error(`[nsfw:${cmd.name}] envío falló:`, err.message)
    try { await reply({ image: source, caption }, { mentions }) } catch { await reply(caption, { mentions }) }
  }
}

// ═════════ COMANDO .nsfw / .n ═════════
const ON = ['on', 'activar', 'encender', 'prender', '1']
const OFF = ['off', 'desactivar', 'apagar', '0']

const listLines = cat =>
  (cat ? [cat] : CATEGORIES).flatMap(c => [
    CATEGORY_LABEL[c],
    ...byCategory(c).map(x => `• ${x.name} ${x.emoji}${x.requiresTarget ? ' (@usuario)' : ''}`),
    ''
  ]).slice(0, -1)

const nsfwCommand = {
  name: 'nsfw',
  aliases: ['n'],
  description: 'Reacciones NSFW (on/off, list, cat, r)',

  async run(ctx) {
    const { sock, msg, from, sender, isGroup, isOwner, chat, args, reply, usedPrefix: p } = ctx
    const sub = (args[0] || '').toLowerCase()

    // on / off (solo admins en grupos)
    if (ON.includes(sub) || OFF.includes(sub)) {
      if (!isGroup) return reply(card({ title: 'NSFW', icon: '🔞', intro: 'En privado siempre está activo; on/off es solo para grupos' }))
      const admin = isOwner || findParticipant(await getGroup(sock, from), sender)?.admin
      if (!admin) return reply(card({ title: 'AVISO', icon: '⚠️', intro: 'Solo los admins pueden activar o desactivar el NSFW' }))

      const turnOn = ON.includes(sub)
      if (turnOn === Boolean(chat?.nsfw)) return reply(card({ title: 'NSFW', icon: '🔞', intro: `Ya estaba ${turnOn ? 'activado' : 'desactivado'}` }))
      await updateChat(from, { $set: { nsfw: turnOn } })
      return reply(card({
        title: `NSFW ${turnOn ? 'ACTIVADO' : 'DESACTIVADO'}`, icon: '🔞',
        intro: turnOn ? 'Ya se pueden usar las reacciones NSFW en este grupo' : 'Reacciones NSFW desactivadas en este grupo',
        fields: [['Ver comandos', `${p}nsfw list`, '📜']],
        outro: turnOn ? 'DISFRUTEN CON RESPETO' : 'LISTO'
      }))
    }

    if (sub === 'status' || sub === 'estado') {
      return reply(card({ title: 'NSFW', icon: '🔞', intro: `Estado: ${enabled(ctx) ? 'activado 🔞' : 'desactivado'}` }))
    }

    // list [categoría]
    if (sub === 'list' || sub === 'lista') {
      const cat = (args[1] || '').toLowerCase()
      if (cat && !isCategory(cat)) return reply(card({ title: 'NSFW', icon: '🔞', intro: `Categoría inexistente. Usa: ${CATEGORIES.join(', ')}` }))
      return reply(card({ title: 'NSFW LISTA', icon: '📜', lines: listLines(cat || null), outro: `USA ${p}NOMBRE @USUARIO` }))
    }

    // cat <categoría> / r (aleatorio)
    if (sub === 'cat' || sub === 'r') {
      const cat = (args[1] || '').toLowerCase()
      if (sub === 'cat' && !isCategory(cat)) {
        return reply(card({ title: 'NSFW', icon: '🔞', intro: 'Elige una categoría', fields: [['Categorías', CATEGORIES.join(', '), '📂'], ['Ejemplo', `${p}nsfw cat solo`, '💡']] }))
      }
      const hasTarget = Boolean(getTarget(msg, args))
      const pool = (sub === 'cat' ? byCategory(cat) : COMMANDS).filter(c => !c.requiresTarget || hasTarget)
      if (!pool.length) return reply(card({ title: 'NSFW', icon: '🔞', intro: 'Esa categoría necesita que etiquetes a alguien o respondas a su mensaje' }))
      return ejecutar(ctx, pick(pool))
    }

    // .nsfw <reacción> (atajo)
    const direct = findCommand(sub)
    if (direct) return ejecutar(ctx, direct)

    await reply(card({
      title: 'NSFW', icon: '🔞', intro: 'Reacciones NSFW con GIFs',
      fields: [
        ['Activar/Desactivar', `${p}nsfw on / off (admins)`, '⚙️'],
        ['Ver todo', `${p}nsfw list [categoría]`, '📜'],
        ['Aleatorio de categoría', `${p}nsfw cat <categoría> @usuario`, '🎲'],
        ['Aleatorio global', `${p}nsfw r @usuario`, '🎰'],
        ['Directo', `${p}lewd @usuario  ·  ${p}neko`, '🔥']
      ],
      lines: [`Categorías: ${CATEGORIES.join(', ')}`],
      outro: 'SOLO PARA MAYORES'
    }))
  }
}

// ═════════ EXPORT: .nsfw + una reacción oculta por cada comando del catálogo ═════════
export default [
  nsfwCommand,
  ...COMMANDS.map(cmd => ({
    name: cmd.name,
    aliases: cmd.aliases,
    description: `Reacción NSFW: ${cmd.name}`,
    hidden: true, // el menú solo muestra .nsfw; las reacciones se ven con .nsfw list
    run: ctx => ejecutar(ctx, cmd, { silentIfOff: true })
  }))
]
