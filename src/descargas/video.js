// .video / .mp4 / .mp4doc → YouTube a video (mp4). Todo en este archivo: imports, funciones y comando.
// Motores (en orden): yt-dlp (si está instalado) → youtubei.js (360p con audio) → Vreden (360/480/720p).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import axios from 'axios'
import { card } from '../../core/style.js'
import { enviarProducto } from '../../core/producto.js'

const execFileAsync = promisify(execFile)
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const MAX_MIN = 30 // videos más largos que esto se rechazan
const MAX_VIDEO_MB = 100 // por encima va como documento
const sleep = ms => new Promise(r => setTimeout(r, ms))
const conLimite = (promesa, ms) =>
  Promise.race([promesa, sleep(ms).then(() => { throw new Error(`no respondió en ${ms / 1000}s`) })])

// ───────────── Utilidades ─────────────
const esLinkYoutube = s => /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)/i.test(s)
const idDeLink = link => link.match(/(?:v=|youtu\.be\/|shorts\/)([a-zA-Z0-9_-]{11})/)?.[1] || ''
const textoDe = v => (v == null ? '' : typeof v === 'string' ? v : v.text ?? String(v))
const nombreSeguro = (s, def = 'video') =>
  String(s || def).replace(/[\\/:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || def
const reloj = seg => {
  const t = Math.round(Number(seg) || 0)
  if (!t) return 'No disponible'
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
const borrar = ruta => { try { if (ruta) fs.unlinkSync(ruta) } catch {} }
const tmp = ext => path.join(os.tmpdir(), `keke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`)

// ───────────── YouTube: búsqueda e info (youtubei.js) ─────────────
let clientePromise
function obtenerCliente() {
  clientePromise ??= (async () => {
    const { Innertube, Platform } = await import('youtubei.js')
    Platform.shim.eval = async (data, env) => {
      const props = []
      if (env.n) props.push(`n: exportedVars.nFunction("${env.n}")`)
      if (env.sig) props.push(`sig: exportedVars.sigFunction("${env.sig}")`)
      return new Function(`${data.output}\nreturn { ${props.join(', ')} }`)()
    }
    return Innertube.create()
  })().catch(e => { clientePromise = null; throw e })
  return clientePromise
}

async function buscarVideo(consulta) {
  if (esLinkYoutube(consulta)) {
    const id = idDeLink(consulta)
    const url = `https://www.youtube.com/watch?v=${id}`
    const { data } = await axios.get('https://www.youtube.com/oembed', {
      params: { url, format: 'json' }, headers: { 'User-Agent': UA }, timeout: 15000
    })
    let duracion = 0
    try { // la duración es opcional (solo sirve para el límite y la tarjeta)
      const yt = await obtenerCliente()
      for (const client of ['TV', 'WEB_EMBEDDED', 'MWEB']) {
        try {
          const info = await conLimite(yt.getBasicInfo(id, { client }), 8000)
          if (info?.basic_info?.duration) { duracion = info.basic_info.duration; break }
        } catch {}
      }
    } catch {}
    return { id, url, titulo: data?.title || 'Sin título', canal: data?.author_name || 'Desconocido', duracion }
  }
  // 1) youtubei.js (con un reintento)  2) respaldo: leer la página de resultados
  for (let intento = 0; intento < 2; intento++) {
    try {
      const yt = await obtenerCliente()
      const res = await yt.search(consulta, { type: 'video' })
      const videos = res.videos ?? (res.results || []).filter(r => r.type === 'Video')
      const v = videos[0]
      if (v?.id) {
        return {
          id: v.id,
          url: `https://www.youtube.com/watch?v=${v.id}`,
          titulo: textoDe(v.title) || 'Sin título',
          canal: v.author?.name || 'Desconocido',
          duracion: Number(v.duration?.seconds) || 0
        }
      }
      break
    } catch (e) {
      console.log(`[busqueda] youtubei falló: ${String(e.message).split('\n')[0]}`)
      clientePromise = null
      await sleep(500)
    }
  }
  return buscarPorScrape(consulta)
}

// ───────────── Respaldo de búsqueda: leer la página de resultados de YouTube ─────────────
function* videoRenderers(nodo) {
  if (!nodo || typeof nodo !== 'object') return
  if (nodo.videoRenderer?.videoId) yield nodo.videoRenderer
  for (const v of Array.isArray(nodo) ? nodo : Object.values(nodo)) yield* videoRenderers(v)
}

async function buscarPorScrape(consulta) {
  const { data: html } = await axios.get('https://www.youtube.com/results', {
    params: { search_query: consulta, sp: 'EgIQAQ%3D%3D' }, // solo videos
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-419,es;q=0.9', Cookie: 'CONSENT=YES+1; SOCS=CAI' },
    timeout: 20000
  })
  const crudo = String(html).match(/var ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s)?.[1]
  if (!crudo) throw new Error('YouTube no devolvió resultados legibles')
  const v = videoRenderers(JSON.parse(crudo)).next().value
  if (!v) throw new Error('No encontré ningún video con esa búsqueda.')
  const seg = String(v.lengthText?.simpleText || '').split(':').reverse().reduce((a, n, i) => a + (Number(n) || 0) * 60 ** i, 0)
  return {
    id: v.videoId,
    url: `https://www.youtube.com/watch?v=${v.videoId}`,
    titulo: v.title?.runs?.[0]?.text || 'Sin título',
    canal: v.ownerText?.runs?.[0]?.text || 'Desconocido',
    duracion: seg
  }
}

// ───────────── Descarga de archivos a disco (no usa RAM) ─────────────
async function bajarATemporal(url, ext, headers = {}) {
  const ruta = tmp(ext)
  try {
    const res = await axios.get(url, { responseType: 'stream', timeout: 120000, headers: { 'User-Agent': UA, ...headers } })
    await new Promise((ok, fail) => {
      const out = fs.createWriteStream(ruta)
      res.data.pipe(out)
      res.data.on('error', fail)
      out.on('finish', ok)
      out.on('error', fail)
    })
    return ruta
  } catch (e) {
    borrar(ruta)
    throw e
  }
}

// ───────────── Motores de video ─────────────
async function videoYtdlp(link) {
  const base = `keke-ytdlp-${Date.now()}`
  try {
    await execFileAsync('yt-dlp', [
      '--quiet', '--no-warnings', '--no-playlist', '--js-runtimes', 'node',
      // Primero un archivo ya completo (video+audio) H264 hasta 720p: no necesita ffmpeg
      '-f', 'b[vcodec^=avc1][height<=720]/bv*[vcodec^=avc1][height<=720]+ba[acodec^=mp4a]/b[height<=720]/b',
      '--merge-output-format', 'mp4',
      '-o', path.join(os.tmpdir(), `${base}.%(ext)s`), link
    ], { timeout: 300000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 })
  } catch (e) {
    throw new Error(e.code === 'ENOENT' ? 'yt-dlp no instalado' : `yt-dlp falló: ${String(e.stderr || e.message).trim().split('\n').pop()}`)
  }
  const archivo = fs.readdirSync(os.tmpdir()).find(n => n.startsWith(base))
  if (!archivo) throw new Error('yt-dlp no generó archivo')
  return path.join(os.tmpdir(), archivo)
}

// Formato "progresivo" (video+audio juntos, normalmente 360p H264/AAC): WhatsApp lo reproduce sin convertir.
async function videoLocal(link) {
  const yt = await obtenerCliente()
  const id = idDeLink(link)
  let ultimo = new Error('sin formatos de video')
  for (const client of ['TV', 'WEB_EMBEDDED', 'MWEB', 'WEB']) {
    try {
      const info = await yt.getInfo(id, { client })
      const formatos = [...(info.streaming_data?.formats || [])]
        .filter(f => f.has_video && f.has_audio)
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))
      for (const f of formatos) {
        try {
          const url = f.url ?? (await f.decipher(yt.session.player))
          return await bajarATemporal(url, 'mp4')
        } catch (e) { ultimo = e }
      }
    } catch (e) { ultimo = e }
  }
  throw ultimo
}

async function videoVreden(link) {
  const { ytmp4 } = await import('@vreden/youtube_scraper')
  let ultimo = new Error('Vreden no devolvió enlace')
  // 360p primero: es el que WhatsApp reproduce mejor (los de más calidad pueden venir en AV1)
  for (const calidad of [360, 480, 720]) {
    try {
      const d = await conLimite(ytmp4(link, calidad), calidad >= 720 ? 45000 : 30000)
      const url = d?.status && d?.download?.url
      if (!url) continue
      const ruta = await bajarATemporal(url, 'mp4')
      if (fs.statSync(ruta).size < 10 * 1024) { borrar(ruta); throw new Error('archivo vacío') }
      return ruta
    } catch (e) {
      ultimo = e
      if (/no respondió en/.test(e.message)) break // servicio caído: no insistir con otras calidades
    }
  }
  throw ultimo
}

async function descargarVideo(link) {
  const motores = [['yt-dlp', videoYtdlp], ['Vreden', videoVreden], ['local', videoLocal]]
  const fallos = []
  for (const [nombre, fn] of motores) {
    try {
      return await fn(link)
    } catch (e) {
      fallos.push(`${nombre}: ${String(e.message).split('\n')[0]}`)
      console.log(`[video] ${nombre} falló: ${String(e.message).split('\n')[0]}`)
    }
  }
  throw new Error(`Ningún servicio de descarga respondió. Intenta de nuevo en unos minutos.\n${fallos.join(' | ')}`)
}

// ───────────── Envío ─────────────
async function enviarTarjeta(sock, from, msg, sender, info, comoDoc) {
  const texto = card({
    title: comoDoc ? 'MP4 DOC' : 'VIDEO',
    icon: '🎬',
    intro: 'Descargando tu video...',
    fields: [
      ['Título', info.titulo, '💭'],
      ['Duración', reloj(info.duracion), '⏳'],
      ['Canal', info.canal, '📚']
    ],
    lines: [`🔗 ${info.url}`],
    outro: 'UN MOMENTITO'
  })
  try {
    const { data } = await axios.get(`https://i.ytimg.com/vi/${info.id}/hqdefault.jpg`, {
      responseType: 'arraybuffer', timeout: 15000, headers: { 'User-Agent': UA }
    })
    const imagen = Buffer.from(data)
    const titulo = `${comoDoc ? 'MP4 DOC' : 'VIDEO'} 🎬`
    if (await enviarProducto(sock, from, { imagen, titulo, descripcion: info.titulo.slice(0, 60), texto, mentions: [sender], quoted: msg })) return
    await sock.sendMessage(from, { image: imagen, caption: texto, mentions: [sender] }, { quoted: msg })
  } catch {
    await sock.sendMessage(from, { text: texto, mentions: [sender] }, { quoted: msg })
  }
}

export default {
  name: 'video',
  aliases: ['mp4', 'mp4doc'],
  description: 'Descarga el video de YouTube (.mp4doc lo manda como documento)',
  async run({ sock, from, msg, reply, sender, text, command, usedPrefix: p }) {
    const comoDoc = command === 'mp4doc'

    if (!text) {
      return reply(card({
        title: 'VIDEO',
        icon: '🎬',
        intro: 'Dime qué video quieres',
        fields: [
          ['Video', `${p}video <nombre o enlace>`, '🎥'],
          ['Documento', `${p}mp4doc <nombre o enlace>`, '📄']
        ],
        outro: 'CINE PARA TODOS'
      }))
    }

    let ruta
    try {
      const info = await buscarVideo(text)
      if (info.duracion && info.duracion > MAX_MIN * 60) {
        return reply(card({ title: 'VIDEO', icon: '⚠️', intro: `Ese video dura más de ${MAX_MIN} minutos`, outro: 'PRUEBA CON UNO MÁS CORTO' }))
      }

      await enviarTarjeta(sock, from, msg, sender, info, comoDoc)

      ruta = await descargarVideo(info.url)
      const pesoMB = fs.statSync(ruta).size / (1024 * 1024)
      const fileName = `${nombreSeguro(info.titulo)}.mp4`
      const opciones = { quoted: msg, mediaUploadTimeoutMs: 10 * 60 * 1000 }

      if (comoDoc || pesoMB > MAX_VIDEO_MB) {
        await sock.sendMessage(from, { document: { url: ruta }, mimetype: 'video/mp4', fileName }, opciones)
      } else {
        await sock.sendMessage(from, { video: { url: ruta }, mimetype: 'video/mp4', fileName }, opciones)
      }
    } catch (e) {
      console.log(`[video] ${e.stack || e.message}`)
      await reply(card({
        title: 'VIDEO',
        icon: '⚠️',
        intro: 'No pude descargar el video',
        lines: String(e.message).split('\n').slice(0, 2).map(l => l.slice(0, 220)),
        outro: 'INTENTA DE NUEVO'
      }))
    } finally {
      borrar(ruta)
    }
  }
}
