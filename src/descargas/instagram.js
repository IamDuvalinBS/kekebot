// .instagram / .ig → descarga fotos y videos (posts, reels, carruseles) de Instagram. Todo en este archivo.
// Motores (en orden): btch-downloader (igdl) → APIs públicas de respaldo.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import axios from 'axios'
import { card } from '../../core/style.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const MAX_ITEMS = 10
const MAX_VIDEO_MB = 100
const sleep = ms => new Promise(r => setTimeout(r, ms))
const conLimite = (p, ms) => Promise.race([p, sleep(ms).then(() => { throw new Error(`no respondió en ${ms / 1000}s`) })])
const borrar = ruta => { try { if (ruta) fs.unlinkSync(ruta) } catch {} }

const esLinkIG = s => /instagram\.com\/(?:p|reels?|tv|share)\//i.test(s)
const sacarLink = s => String(s).match(/https?:\/\/\S+/)?.[0] || ''

// Junta los enlaces de medios de cualquier forma de respuesta (ignora miniaturas y el enlace original)
function recolectar(v, clave = '', salida = []) {
  if (!v) return salida
  if (typeof v === 'string') {
    if (/^https?:\/\//i.test(v) && !/thumb|cover|preview|avatar|profile|poster/i.test(clave) && !/instagram\.com\/(?:p|reels?|tv|share)\//i.test(v)) salida.push(v)
  } else if (Array.isArray(v)) v.forEach(x => recolectar(x, clave, salida))
  else if (typeof v === 'object') Object.entries(v).forEach(([k, x]) => recolectar(x, k, salida))
  return salida
}

// ───────────── Motores de MaxiProyec ─────────────
// ASTA: API con clave (la de MaxiProyec). Se puede cambiar con la variable ASTA_API_KEY en el .env.
const ASTA_URL = process.env.ASTA_API_URL || 'https://astabot.hidenplay.net/api/v1/dl/instagram'
async function conAsta(link) {
  const key = process.env.ASTA_API_KEY || 'ASTA-7C5O6EF95JIHVZTWNZ55'
  const res = await axios.get(ASTA_URL, { params: { url: link, key }, responseType: 'stream', timeout: 20000, validateStatus: () => true })
  const mime = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
  const corte = setTimeout(() => res.data.destroy(new Error('la API tardó demasiado')), 180000)
  try {
    // A) responde con el archivo directo → se guarda en disco
    if (res.status === 200 && (mime.startsWith('video/') || mime.startsWith('image/'))) {
      const esVideo = mime.startsWith('video/')
      const ruta = path.join(os.tmpdir(), `keke-asta-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${esVideo ? 'mp4' : 'jpg'}`)
      try {
        await new Promise((ok, fail) => {
          const out = fs.createWriteStream(ruta)
          res.data.on('error', fail)
          out.on('error', fail)
          out.on('finish', ok)
          res.data.pipe(out)
        })
      } catch (e) { borrar(ruta); throw e }
      return [{ ruta, tipo: esVideo ? 'video' : 'image' }]
    }
    // B) responde un JSON con enlaces
    let texto = ''
    for await (const trozo of res.data) { texto += trozo; if (texto.length > 1024 * 1024) break }
    let datos = null
    try { datos = JSON.parse(texto) } catch {}
    if (res.status !== 200 || datos?.status === false || datos?.success === false || datos?.error) {
      throw new Error(datos?.message || datos?.error || datos?.msg || `HTTP ${res.status}`)
    }
    const urls = recolectar(datos?.result ?? datos?.data ?? datos)
    if (!urls.length) throw new Error('no encontró contenido')
    return urls
  } finally { clearTimeout(corte) }
}

async function conFerdev(link) {
  const { data } = await axios.get('https://api.ferdev.my.id/downloader/igdl', { params: { link }, timeout: 15000, headers: { 'User-Agent': UA } })
  const items = data?.data || data?.result || []
  const urls = (Array.isArray(items) ? items : []).map(i => (typeof i === 'string' ? i : i?.url)).filter(u => /^https?:\/\//i.test(u || ''))
  if (!urls.length) throw new Error('sin medios')
  return urls
}


// yt-dlp (si está instalado: pip install -U "yt-dlp[default,curl-cffi]"). Con YTDLP_COOKIES=/ruta/cookies.txt entra a lo que pide sesión.
async function conYtdlp(link) {
  const base = `keke-igyt-${Date.now()}`
  const args = ['--quiet', '--no-warnings', '--yes-playlist', '-I', `1:${MAX_ITEMS}`, '--socket-timeout', '30',
    '-S', 'res:720,vcodec:h264', '-f', 'bv*+ba/b', '--merge-output-format', 'mp4', '-o', path.join(os.tmpdir(), `${base}_%(autonumber)02d.%(ext)s`)]
  if (process.env.YTDLP_COOKIES && fs.existsSync(process.env.YTDLP_COOKIES)) args.push('--cookies', process.env.YTDLP_COOKIES)
  args.push(link)
  try {
    await promisify(execFile)('yt-dlp', args, { timeout: 240000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 })
  } catch (e) {
    throw new Error(e.code === 'ENOENT' ? 'yt-dlp no instalado' : `yt-dlp: ${String(e.stderr || e.message).trim().split('\n').pop().slice(0, 120)}`)
  }
  const archivos = fs.readdirSync(os.tmpdir()).filter(n => n.startsWith(base)).sort().map(n => {
    const ruta = path.join(os.tmpdir(), n)
    const ext = n.split('.').pop().toLowerCase()
    if (['mp4', 'mkv', 'webm', 'mov', 'm4v'].includes(ext)) return { ruta, tipo: 'video' }
    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return { ruta, tipo: 'image' }
    borrar(ruta)
    return null
  }).filter(Boolean)
  if (!archivos.length) throw new Error('yt-dlp no generó archivos')
  return archivos
}

async function conBtch(link) {
  const mod = await import('btch-downloader')
  const igdl = mod.igdl || mod.default?.igdl
  if (typeof igdl !== 'function') throw new Error('btch-downloader no incluye igdl')
  return recolectar(await conLimite(igdl(link), 30000))
}

const codigoDe = link => link.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([\w-]+)/i)?.[1]
const desescapar = t => String(t).replace(/\\u0026/g, '&').replace(/\\\//g, '/').replace(/&amp;/g, '&')

// Consulta interna de Instagram (la que usa la web para un post público)
async function conGraphql(link) {
  const code = codigoDe(link)
  if (!code) throw new Error('no pude leer el código del post')
  const { data } = await axios.get('https://www.instagram.com/graphql/query/', {
    params: { doc_id: '8845758582119845', variables: JSON.stringify({ shortcode: code, fetch_tagged_user_count: null, hoisted_comment_id: null, hoisted_reply_id: null }) },
    headers: { 'User-Agent': UA, 'X-IG-App-ID': '936619743392459', 'Accept-Language': 'es-419,es;q=0.9' },
    timeout: 25000
  })
  const m = data?.data?.xdt_shortcode_media || data?.data?.shortcode_media
  if (!m) throw new Error('Instagram no devolvió el post')
  const nodos = m.edge_sidecar_to_children?.edges?.map(e => e.node) || [m]
  const urls = nodos.map(n => (n.is_video ? n.video_url : n.display_url)).filter(Boolean)
  if (!urls.length) throw new Error('sin medios')
  return urls
}

// La página "embed" pública del post
async function conEmbed(link) {
  const code = codigoDe(link)
  if (!code) throw new Error('no pude leer el código del post')
  const { data: html } = await axios.get(`https://www.instagram.com/p/${code}/embed/captioned/`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-419,es;q=0.9' }, timeout: 25000
  })
  const videos = [...String(html).matchAll(/"video_url":"(.*?)"/g)].map(m => desescapar(m[1]))
  if (videos.length) return videos
  const fotos = [...String(html).matchAll(/class="EmbeddedMediaImage"[^>]*?src="(.*?)"/g)].map(m => desescapar(m[1]))
  if (!fotos.length) throw new Error('sin medios')
  return fotos
}

async function obtenerEnlaces(textoLink) {
  const link = textoLink.split('?')[0] // fuera ?fqnt=..., ?igsh=... (estorban a los servicios)
  const fallos = []
  for (const [nombre, fn] of [['ASTA', conAsta], ['yt-dlp', conYtdlp], ['btch', conBtch], ['graphql', conGraphql], ['embed', conEmbed], ['ferdev', conFerdev]]) {
    try {
      const urls = [...new Set(await fn(link))] // pueden ser enlaces (texto) o archivos ya bajados ({ ruta, tipo })
      if (urls.length) return urls.slice(0, MAX_ITEMS)
      fallos.push(`${nombre}: sin medios`)
    } catch (e) {
      fallos.push(`${nombre}: ${String(e.response?.status ? `HTTP ${e.response.status}` : e.message).split('\n')[0]}`)
    }
  }
  throw new Error(`Instagram no respondió (post privado, borrado o servicio caído). ${fallos.join(' | ')}`)
}

// ───────────── Compatibilidad con WhatsApp (ffmpeg) ─────────────
// WhatsApp muestra "problema con el archivo de video" si el video no es H.264/AAC o no está optimizado.
// Necesita ffmpeg (Termux: pkg install ffmpeg). Sin ffmpeg, manda el archivo tal cual.
const execFileAsync = promisify(execFile)
async function compatibleWhatsApp(ruta) {
  try {
    const { stdout } = await execFileAsync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', ruta], { timeout: 30000, maxBuffer: 5 * 1024 * 1024 })
    const pistas = JSON.parse(stdout).streams || []
    const v = pistas.find(x => x.codec_type === 'video')
    const a = pistas.find(x => x.codec_type === 'audio')
    if (!v) throw new Error('el archivo no tiene video')
    const bien = v.codec_name === 'h264' && v.pix_fmt === 'yuv420p' && (!a || a.codec_name === 'aac') &&
      ['Baseline', 'Constrained Baseline', 'Main', 'High'].includes(v.profile || 'Main')
    const salida = ruta.replace(/\.\w+$/, '') + '-wa.mp4'
    const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', ruta,
      ...(bien ? ['-c', 'copy'] : ['-c:v', 'libx264', '-preset', 'superfast', '-crf', '24', '-profile:v', 'main', '-level', '4.0', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k']),
      '-movflags', '+faststart', salida]
    await execFileAsync('ffmpeg', args, { timeout: 240000, killSignal: 'SIGKILL', maxBuffer: 5 * 1024 * 1024 })
    if (fs.statSync(salida).size < 2048) throw new Error('ffmpeg dejó un archivo vacío')
    borrar(ruta)
    return salida
  } catch (e) {
    console.log(`[ffmpeg] no pude arreglar el video (${e.code === 'ENOENT' ? 'ffmpeg/ffprobe no instalado' : String(e.message).split('\n')[0]}); lo mando tal cual`)
    return ruta
  }
}

// Baja a disco y detecta si es foto o video por el tipo de contenido
async function bajar(url) {
  const res = await axios.get(url, {
    responseType: 'stream', timeout: 120000, maxRedirects: 5,
    headers: { 'User-Agent': UA, Referer: 'https://www.instagram.com/', Accept: '*/*' }
  })
  const mime = String(res.headers['content-type'] || '')
  const esVideo = /video/i.test(mime) || /\.mp4(\?|$)/i.test(url)
  const esFoto = /image/i.test(mime) || /\.(jpe?g|png|webp)(\?|$)/i.test(url)
  if (!esVideo && !esFoto) { res.data.destroy(); throw new Error('no es foto ni video') }
  const ruta = path.join(os.tmpdir(), `keke-ig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${esVideo ? 'mp4' : 'jpg'}`)
  try {
    await new Promise((ok, fail) => {
      const out = fs.createWriteStream(ruta)
      res.data.pipe(out)
      res.data.on('error', fail)
      out.on('finish', ok)
      out.on('error', fail)
    })
    if (fs.statSync(ruta).size < 2 * 1024) throw new Error('archivo vacío')
    return { ruta, tipo: esVideo ? 'video' : 'image' }
  } catch (e) {
    borrar(ruta)
    throw e
  }
}

// ───────────── Álbum (Baileys de Fer: { album: [...] }) ─────────────
// Si el álbum falla, manda los archivos sueltos para no perder nada.
async function enviarAlbum(sock, from, items, quoted) {
  const opciones = { quoted, mediaUploadTimeoutMs: 10 * 60 * 1000 }
  const contenido = i => ({
    [i.tipo]: { url: i.ruta },
    ...(i.tipo === 'video' ? { mimetype: 'video/mp4' } : {}),
    ...(i.caption ? { caption: i.caption } : {})
  })
  if (items.length > 1) {
    try {
      await sock.sendMessage(from, { album: items.map(contenido) }, opciones)
      return
    } catch (e) {
      console.log(`[album] falló, mando sueltos: ${e.message}`)
    }
  }
  for (const i of items) await sock.sendMessage(from, contenido(i), opciones)
}

export default {
  name: 'instagram',
  aliases: ['ig', 'igdl'],
  description: 'Descarga fotos y videos de Instagram (posts, reels, carruseles)',
  async run({ sock, from, msg, reply, text, usedPrefix: p }) {
    const link = sacarLink(text)
    if (!link || !esLinkIG(link)) {
      return reply(card({
        title: 'INSTAGRAM',
        icon: '📸',
        intro: 'Pásame un enlace de Instagram',
        fields: [['Uso', `${p}ig https://www.instagram.com/reel/xxxx`, '💡']],
        lines: ['Posts, reels y carruseles (fotos y videos)'],
        outro: 'FOTOS Y VIDEOS'
      }))
    }

    const archivos = []
    try {
      const urls = await obtenerEnlaces(link)
      const res = await Promise.allSettled(urls.map(u => (typeof u === 'string' ? bajar(u) : u)))
      for (const r of res) {
        if (r.status !== 'fulfilled') continue
        if (r.value.tipo === 'video' && fs.statSync(r.value.ruta).size / (1024 * 1024) > MAX_VIDEO_MB) { borrar(r.value.ruta); continue }
        archivos.push(r.value.tipo === 'video' ? { ...r.value, ruta: await compatibleWhatsApp(r.value.ruta) } : r.value)
      }
      if (!archivos.length) throw new Error('No pude bajar los archivos de ese post.')

      const fotos = archivos.filter(a => a.tipo === 'image').length
      const videos = archivos.length - fotos
      const caption = card({
        title: 'INSTAGRAM',
        icon: '📸',
        intro: 'Aquí tienes tu descarga',
        fields: [
          videos && ['Videos', String(videos), '🎬'],
          fotos && ['Fotos', String(fotos), '🖼️']
        ].filter(Boolean),
        outro: 'LISTO'
      })
      await enviarAlbum(sock, from, archivos.map((a, i) => ({ ...a, caption: i === 0 ? caption : undefined })), msg)
    } catch (e) {
      console.log(`[instagram] ${e.stack || e.message}`)
      await reply(card({
        title: 'INSTAGRAM',
        icon: '⚠️',
        intro: 'No pude descargar ese enlace',
        lines: [String(e.message).split('\n')[0].slice(0, 220)],
        outro: 'REVISA EL ENLACE E INTENTA DE NUEVO'
      }))
    } finally {
      archivos.forEach(a => borrar(a.ruta))
    }
  }
}
