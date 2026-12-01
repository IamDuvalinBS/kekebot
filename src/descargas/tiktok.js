// .tiktok / .tt → descarga videos (sin marca de agua) y fotos de TikTok. Todo en este archivo.
// Motores (en orden): tikwm (GET/POST, dos dominios) → btch-downloader.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import axios from 'axios'
import { card } from '../../core/style.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const TIKWM = ['https://www.tikwm.com', 'https://tikwm.com']
const MAX_VIDEO_MB = 100 // por encima va como documento
const MAX_FOTOS = 10
const MAX_VIDEOS = 10 // máximo en una búsqueda
const POR_DEFECTO = 3 // si el usuario no pide cantidad
const MAX_ALBUM_MB = 60 // en álbum, videos más pesados se saltan
const sleep = ms => new Promise(r => setTimeout(r, ms))

// ───────────── Utilidades ─────────────
const esLinkTikTok = s => /tiktok\.com|(^|\/\/|\.)tt\.site\//i.test(s)
const sacarLink = s => String(s).match(/https?:\/\/\S+/)?.[0] || ''
const recortar = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
const compacto = n => {
  n = Number(n) || 0
  return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n)
}
const reloj = seg => {
  const t = Math.round(Number(seg) || 0)
  return t > 0 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : ''
}
const borrar = ruta => { try { if (ruta) fs.unlinkSync(ruta) } catch {} }
const absoluta = (u, base) => (!u ? '' : String(u).startsWith('/') ? `${base}${u}` : u)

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

// ───────────── Motor 1: tikwm ─────────────
async function pedirTikwm(link, metodo, base) {
  const cabeceras = {
    'User-Agent': UA,
    Accept: 'application/json, text/javascript, */*; q=0.01',
    Origin: base,
    Referer: `${base}/`,
    'X-Requested-With': 'XMLHttpRequest'
  }
  for (let intento = 0; intento < 3; intento++) {
    const { data } = metodo === 'POST'
      ? await axios.post(`${base}/api/`, new URLSearchParams({ url: link, hd: '1' }).toString(), {
          headers: { ...cabeceras, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, timeout: 12000
        })
      : await axios.get(`${base}/api/`, { params: { url: link, hd: 1 }, headers: cabeceras, timeout: 12000 })

    if (data?.code === 0 && data.data) return { d: data.data, base }
    if (/limit/i.test(String(data?.msg))) { await sleep(1400); continue } // 1 petición por segundo
    throw new Error(data?.msg || 'TikTok no devolvió datos (video privado o borrado).')
  }
  throw new Error('TikTok limitó las peticiones, intenta de nuevo en unos segundos.')
}

async function mediaConTikwm(link) {
  let ultimo
  for (const base of TIKWM) {
    for (const metodo of ['GET', 'POST']) {
      try {
        const { d } = await pedirTikwm(link, metodo, base)
        const fotos = (d.images || []).map(u => absoluta(u, base)).filter(Boolean)
        const videos = [...new Set([d.play, d.hdplay].filter(Boolean).map(u => absoluta(u, base)))]
        if (!fotos.length && !videos.length) throw new Error('tikwm no devolvió medios')
        return {
          fotos,
          videos,
          titulo: recortar(d.title, 120),
          autor: String(d.author?.unique_id || d.author?.nickname || '').trim().slice(0, 30),
          duracion: d.duration,
          vistas: d.play_count,
          likes: d.digg_count
        }
      } catch (e) {
        ultimo = e
        if (/url parsing|private|not exist|removed|deleted|unavailable/i.test(String(e.message))) throw e // culpa del enlace, no del servicio
        console.log(`[tiktok] tikwm ${metodo} ${base.replace('https://', '')} falló: ${String(e.response?.status ? `HTTP ${e.response.status}` : e.message).split('\n')[0]}`)
      }
    }
  }
  throw ultimo || new Error('tikwm no respondió')
}

// ───────────── Motor 2: btch-downloader (respaldo) ─────────────
const enlacesDe = (valor, salida = []) => {
  if (!valor) return salida
  if (typeof valor === 'string') { if (/^https?:\/\//i.test(valor)) salida.push(valor) }
  else if (Array.isArray(valor)) valor.forEach(x => enlacesDe(x, salida))
  else if (typeof valor === 'object') Object.values(valor).forEach(x => enlacesDe(x, salida))
  return salida
}

async function mediaConBtch(link) {
  const modulo = await import('btch-downloader')
  const ttdl = modulo.ttdl || modulo.default?.ttdl
  if (typeof ttdl !== 'function') throw new Error('btch-downloader no incluye ttdl')
  const r = await Promise.race([ttdl(link), sleep(30000).then(() => { throw new Error('btch-downloader no respondió en 30s') })])
  const videos = enlacesDe(r?.video ?? r?.result?.video ?? r?.data?.video).filter(u => !/\.(jpe?g|png|webp)(\?|$)/i.test(u))
  if (!videos.length) throw new Error('btch-downloader no devolvió video')
  return { fotos: [], videos: [...new Set(videos)].slice(0, 3), titulo: recortar(r?.title, 120), autor: '', duracion: 0, vistas: 0, likes: 0 }
}

const MOTORES_ENLACE = [['tikwm', mediaConTikwm], ['APIs', mediaConApis], ['btch', mediaConBtch], ['yt-dlp', mediaConYtdlp]]
let motorBueno = null // el último motor que funcionó se prueba primero
const motorCaidoHasta = {} // un motor que se cayó (timeout, 403, no instalado) se salta 5 min
async function obtenerMedia(link) {
  const fallos = []
  const orden = [...MOTORES_ENLACE].sort((x, y) => (y[0] === motorBueno) - (x[0] === motorBueno))
  const disponibles = orden.filter(([n]) => (motorCaidoHasta[n] || 0) < Date.now())
  for (const [nombre, fn] of disponibles.length ? disponibles : orden) {
    try {
      const r = await fn(link)
      motorBueno = nombre
      return r
    } catch (e) {
      const msg = String(e.message).split('\n')[0]
      fallos.push(`${nombre}: ${msg}`)
      console.log(`[tiktok] enlace: ${nombre} falló: ${msg}`)
      if (nombre === motorBueno) motorBueno = null
      if (!/url parsing|private|not exist|removed|deleted|unavailable/i.test(msg)) motorCaidoHasta[nombre] = Date.now() + 5 * 60 * 1000
    }
  }
  throw new Error(fallos.join(' | '))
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

// ───────────── Descarga a disco (con el Referer que pide el CDN de TikTok) ─────────────
async function bajarVideo(urls) {
  let ultimo
  for (const url of urls) {
    const ruta = path.join(os.tmpdir(), `keke-tt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mp4`)
    try {
      const res = await axios.get(url, {
        responseType: 'stream', timeout: 120000, maxRedirects: 5,
        headers: { 'User-Agent': UA, Referer: 'https://www.tiktok.com/', Accept: '*/*' }
      })
      await new Promise((ok, fail) => {
        const out = fs.createWriteStream(ruta)
        res.data.pipe(out)
        res.data.on('error', fail)
        out.on('finish', ok)
        out.on('error', fail)
      })
      if (fs.statSync(ruta).size < 10 * 1024) throw new Error('archivo vacío')
      const cab = Buffer.alloc(12)
      const fd = fs.openSync(ruta, 'r'); fs.readSync(fd, cab, 0, 12, 0); fs.closeSync(fd)
      const esVideo = cab.toString('latin1', 4, 8) === 'ftyp' || (cab[0] === 0x1a && cab[1] === 0x45 && cab[2] === 0xdf && cab[3] === 0xa3)
      if (!esVideo) throw new Error('lo descargado no es un video')
      return await compatibleWhatsApp(ruta)
    } catch (e) {
      ultimo = e
      borrar(ruta)
    }
  }
  throw ultimo || new Error('No pude bajar el video')
}


// ───────────── Búsqueda / tendencias (tikwm) ─────────────
async function pedirListaTikwm(ruta, params) {
  let ultimo
  for (const base of TIKWM) {
    for (const metodo of ['GET', 'POST']) { // tikwm a veces bloquea uno de los dos (403)
      for (let intento = 0; intento < 3; intento++) {
        try {
          const cabeceras = {
            'User-Agent': UA, Accept: 'application/json, text/javascript, */*; q=0.01', Origin: base, Referer: `${base}/`,
            'X-Requested-With': 'XMLHttpRequest'
          }
          const { data } = metodo === 'POST'
            ? await axios.post(`${base}/api/${ruta}`, new URLSearchParams(params).toString(), {
                headers: { ...cabeceras, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, timeout: 10000
              })
            : await axios.get(`${base}/api/${ruta}`, { params, headers: cabeceras, timeout: 10000 })
          if (data?.code === 0 && data.data) return { d: data.data, base }
          if (/limit/i.test(String(data?.msg))) { await sleep(1400); continue }
          throw new Error(data?.msg || 'TikTok no devolvió resultados.')
        } catch (e) {
          ultimo = e
          console.log(`[tiktok] ${ruta} ${metodo} ${base.replace('https://', '')}: ${e.response?.status ? `HTTP ${e.response.status}` : e.message}`)
          break // siguiente método / dominio
        }
      }
    }
  }
  throw ultimo || new Error('tikwm no respondió')
}

// Respaldo: las APIs que usa MaxiProyec (FAA y Delirius). Su JSON varía, así que se busca de todo:
// videos con enlace directo y también enlaces de tiktok.com/@usuario/video/id (que luego se resuelven uno a uno).
const CLAVES_VIDEO = ['nowm', 'no_watermark', 'play', 'hdplay', 'video', 'video_url', 'play_url', 'download']
const esUrl = u => typeof u === 'string' && /^https?:\/\//i.test(u)
const EXT_NO_VIDEO = /\.(jpe?g|png|webp|heic|mp3|m4a)(\?|$)/i

function juntarResultados(n, directos = [], enlaces = new Set(), prof = 0) {
  if (n == null || prof > 8) return { directos, enlaces }
  if (typeof n === 'string') {
    for (const m of n.matchAll(/tiktok\.com\/(@[\w.\-]+)\/video\/(\d{17,20})/gi)) enlaces.add(`https://www.tiktok.com/${m[1]}/video/${m[2]}`)
  } else if (Array.isArray(n)) {
    n.forEach(x => juntarResultados(x, directos, enlaces, prof + 1))
  } else if (typeof n === 'object') {
    const urls = [...new Set(CLAVES_VIDEO.map(k => n[k]).filter(u => esUrl(u) && !EXT_NO_VIDEO.test(u)))]
    const autor = typeof n.author === 'string' ? n.author : n.author?.unique_id || n.author?.username || n.author?.uniqueId
    const usuario = String(autor || n.unique_id || n.username || '').replace(/^@/, '')
    const id = [n.video_id, n.aweme_id, n.id].map(String).find(x => /^\d{17,20}$/.test(x))
    if (urls.length) {
      directos.push({
        urls, titulo: recortar(n.title || n.desc || n.description, 80), autor: usuario.slice(0, 30),
        duracion: Number(n.duration) || 0, vistas: n.play_count, likes: n.digg_count
      })
    } else if (usuario && /^[\w.\-]+$/.test(usuario) && id) {
      enlaces.add(`https://www.tiktok.com/@${usuario}/video/${id}`)
    }
    for (const v of Object.values(n)) juntarResultados(v, directos, enlaces, prof + 1)
  }
  return { directos, enlaces }
}

async function buscarConApis(consulta) {
  const pedidos = [
    ['FAA', () => axios.get('https://api-faa.my.id/faa/tiktok-search', { params: { q: consulta }, timeout: 20000, headers: { 'User-Agent': UA } })],
    ['Delirius', () => axios.get('https://api.delirius.online/search/tiktoksearch', { params: { query: consulta }, timeout: 20000, headers: { 'User-Agent': UA } })]
  ]
  const resultados = await Promise.allSettled(pedidos.map(([, f]) => f()))
  const directos = []
  const enlaces = new Set()
  const motivos = []
  resultados.forEach((r, i) => {
    const nombre = pedidos[i][0]
    if (r.status === 'rejected') return motivos.push(`${nombre}: ${r.reason?.response?.status ? `HTTP ${r.reason.response.status}` : r.reason?.message}`)
    const j = juntarResultados(r.value?.data)
    console.log(`[tiktok] ${nombre}: HTTP ${r.value?.status}, ${j.directos.length} directos, ${j.enlaces.size} enlaces · muestra: ${JSON.stringify(r.value?.data).slice(0, 220)}`)
    if (!j.directos.length && !j.enlaces.size) motivos.push(`${nombre}: sin resultados`)
    directos.push(...j.directos)
    j.enlaces.forEach(e => enlaces.add(e))
  })
  const lista = [...directos, ...[...enlaces].map(link => ({ link, autor: link.match(/@([\w.\-]+)/)?.[1] || '' }))]
  if (!lista.length) throw new Error(motivos.join(' · ') || 'las APIs no devolvieron videos')
  return lista
}


// Respaldo final: buscadores web (DuckDuckGo, Bing, Brave) → enlaces de tiktok.com/@usuario/video/id
async function buscarPorWeb(consulta, minimo = 8) {
  const consultas = [`${consulta} tiktok site:tiktok.com/@`, `${consulta} tiktok video`]
  const enlaces = new Set()
  const motivos = []
  for (const q of consultas) {
    await buscarPorWebUna(q, enlaces, motivos)
    if (enlaces.size >= minimo) break
  }
  if (!enlaces.size) throw new Error(`los buscadores web no dieron videos (${motivos.join(' · ') || 'sin resultados'})`)
  return [...enlaces].map(link => ({ link, autor: link.match(/@([\w.\-]+)/)?.[1] || '' }))
}

async function buscarPorWebUna(q, enlaces, motivos) {
  const H = { 'User-Agent': UA, 'Accept-Language': 'es-MX,es;q=0.9' }
  const motores = [
    ['DuckDuckGo', () => axios.post('https://html.duckduckgo.com/html/', new URLSearchParams({ q }).toString(), { headers: { ...H, 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 15000 })],
    ['Bing', () => axios.get('https://www.bing.com/search', { params: { q, count: 30, setlang: 'es' }, headers: H, timeout: 15000 })],
    ['Brave', () => axios.get('https://search.brave.com/search', { params: { q, source: 'web' }, headers: H, timeout: 15000 })]
  ]
  for (const [nombre, pedir] of motores) {
    try {
      const { data } = await pedir()
      const texto = String(data).replace(/&amp;/g, '&').replace(/\\u002[fF]/g, '/').replace(/\\\//g, '/').replace(/%2F/gi, '/').replace(/%40/g, '@')
      const antes = enlaces.size
      for (const m of texto.matchAll(/tiktok\.com\/(@[\w.\-]+)\/video\/(\d{17,20})/gi)) enlaces.add(`https://www.tiktok.com/${m[1]}/video/${m[2]}`)
      console.log(`[tiktok] ${nombre} (web): ${enlaces.size - antes} enlaces nuevos`)
    } catch (e) {
      motivos.push(`${nombre}: ${e.response?.status ? `HTTP ${e.response.status}` : e.message}`)
    }
    if (enlaces.size >= 16) break
  }
}

// Motor de enlace con las APIs de MaxiProyec (Delirius y FAA). Se pueden cambiar con TIKTOK_APIS (plantillas con {url}, separadas por coma).
const APIS_TIKTOK = (process.env.TIKTOK_APIS || 'https://api.delirius.store/download/tiktok?url={url},https://api-faa.my.id/faa/tiktok?url={url}')
  .split(',').map(x => x.trim()).filter(Boolean)
async function mediaConApis(link) {
  const fallos = []
  const IGNORAR = /cover|thumb|avatar|music|audio|image|photo|origin_cover|dynamic/i
  for (const plantilla of APIS_TIKTOK) {
    const host = plantilla.replace(/^https?:\/\//, '').split('/')[0]
    try {
      const { data } = await axios.get(plantilla.replace('{url}', encodeURIComponent(link)), { timeout: 20000, headers: { 'User-Agent': UA } })
      const info = data?.data || data?.result || data
      // cualquier enlace que no sea imagen/audio (los de claves "de video" primero); bajarVideo comprueba cuál es un video de verdad
      const candidatos = []
      const recorrer = (x, clave = '') => {
        if (esUrl(x)) { if (!IGNORAR.test(clave) && !EXT_NO_VIDEO.test(x)) candidatos.push([x, /nowm|no_?watermark|play|hd|video|download|url/i.test(clave) ? 0 : 1]) }
        else if (Array.isArray(x)) x.forEach(y => recorrer(y, clave))
        else if (x && typeof x === 'object') Object.entries(x).forEach(([k, y]) => recorrer(y, k))
      }
      recorrer(info)
      const videos = [...new Set(candidatos.sort((p, q) => p[1] - q[1]).map(c => c[0]))].slice(0, 5)
      if (!videos.length) {
        console.log(`[tiktok] ${host}: sin enlaces · muestra: ${JSON.stringify(data).slice(0, 400)}`)
        throw new Error('sin video en la respuesta')
      }
      return { fotos: [], videos, titulo: recortar(info?.title || info?.desc, 120), autor: '', duracion: 0, vistas: 0, likes: 0 }
    } catch (e) {
      fallos.push(`${host}: ${e.response?.status ? `HTTP ${e.response.status}` : String(e.message).split('\n')[0].slice(0, 60)}`)
    }
  }
  throw new Error(fallos.join(' · '))
}

// yt-dlp (si está instalado: pip install -U yt-dlp). Baja directo de TikTok, sin APIs de terceros.
async function mediaConYtdlp(link) {
  const base = `keke-ttyt-${Date.now()}`
  try {
    await execFileAsync('yt-dlp', ['--quiet', '--no-warnings', '--no-playlist', '--socket-timeout', '20', '-f', 'b[vcodec^=h264]/b', '-o', path.join(os.tmpdir(), `${base}.%(ext)s`), link],
      { timeout: 120000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 })
  } catch (e) {
    throw new Error(e.code === 'ENOENT' ? 'yt-dlp no instalado' : `yt-dlp: ${String(e.stderr || e.message).trim().split('\n').pop().slice(0, 100)}`)
  }
  const archivo = fs.readdirSync(os.tmpdir()).find(n => n.startsWith(base))
  if (!archivo) throw new Error('yt-dlp no generó archivo')
  const ruta = await compatibleWhatsApp(path.join(os.tmpdir(), archivo))
  return { fotos: [], videos: [], ruta, titulo: '', autor: '', duracion: 0, vistas: 0, likes: 0 }
}

const aVideo = (v, base) => ({
  urls: [...new Set([v.play, v.hdplay].filter(Boolean).map(u => absoluta(u, base)))],
  titulo: recortar(v.title, 80),
  autor: String(v.author?.unique_id || v.author?.nickname || '').trim().slice(0, 30),
  duracion: v.duration,
  vistas: v.play_count,
  likes: v.digg_count
})

// consulta vacía = videos en tendencia
let busquedaTikwmCaidaHasta = 0 // si tikwm dio 403/timeout, se salta 10 min (no pierde 30 s en cada búsqueda)
async function buscarVideos(consulta, cantidad) {
  const pedir = Math.min(30, cantidad + 6) // de sobra, por si alguno no se puede bajar o es de fotos
  let videos
  let fallo
  try {
    if (consulta && busquedaTikwmCaidaHasta > Date.now()) throw Object.assign(new Error('tikwm omitido (bloqueó hace poco)'), { omitido: true })
    let r
    if (consulta) {
      r = await pedirListaTikwm('feed/search', { keywords: consulta, count: String(pedir), cursor: '0', web: '1', hd: '1' })
    } else {
      for (const region of ['CO', 'US']) {
        try { r = await pedirListaTikwm('feed/list', { region, count: String(pedir), hd: '1' }); break } catch (e) { fallo = e }
      }
      if (!r) throw fallo
    }
    const lista = Array.isArray(r.d) ? r.d : r.d.videos || []
    videos = lista.filter(v => !v.images?.length).map(v => aVideo(v, r.base)).filter(v => v.urls.length)
  } catch (e) {
    fallo = e
    if (!e.omitido && /403|timeout|ENOTFOUND|ECONN/i.test(String(e.message))) busquedaTikwmCaidaHasta = Date.now() + 10 * 60 * 1000
    console.log(`[tiktok] tikwm falló (${e.message}), pruebo APIs y buscadores web`)
    if (consulta) {
      // las dos fuentes a la vez: se gasta el tiempo de la más lenta, no la suma
      const [rApis, rWeb] = await Promise.allSettled([buscarConApis(consulta), buscarPorWeb(consulta, cantidad + 4)])
      videos = [...(rApis.value || []), ...(rWeb.value || [])]
      if (!videos.length) fallo = new Error([`tikwm: ${e.message}`, rApis.reason && `APIs: ${rApis.reason.message}`, rWeb.reason && `web: ${rWeb.reason.message}`].filter(Boolean).join(' | '))
    }
  }
  if (!videos?.length) {
    if (fallo) throw fallo
    throw new Error(consulta ? `No encontré videos de "${recortar(consulta, 40)}".` : 'No hay videos en tendencia ahora.')
  }
  return videos
}

// Baja hasta `cantidad` videos saltando los que fallen o pesen mucho. Los que ya traen enlace directo se bajan de a 3;
// los que solo traen el enlace de TikTok se resuelven uno por uno (tikwm permite 1 petición por segundo).
async function bajarVarios(videos, cantidad) {
  const listos = []
  let i = 0
  const bajarUno = async (v, k) => {
    let urls = v.urls
    if (!urls?.length && v.link) {
      await sleep(k * 1100) // escalonado: tikwm solo permite 1 petición por segundo
      const m = await obtenerMedia(v.link)
      if (m.ruta) return m.ruta // yt-dlp ya dejó el archivo
      urls = m.videos
    }
    return bajarVideo(urls)
  }
  try {
    while (listos.length < cantidad && i < videos.length) {
      const lote = videos.slice(i, i + Math.min(3, Math.max(1, cantidad - listos.length)))
      i += lote.length
      const res = await Promise.allSettled(lote.map(bajarUno))
      res.forEach((r, k) => {
        if (r.status !== 'fulfilled') return
        if (fs.statSync(r.value).size / (1024 * 1024) > MAX_ALBUM_MB) return borrar(r.value)
        listos.push({ ...lote[k], ruta: r.value })
      })
    }
  } catch (e) {
    listos.forEach(l => borrar(l.ruta))
    throw e
  }
  return listos.slice(0, cantidad)
}

// ".tt keke 6" · ".tt 6 keke" · ".tt 6" (tendencias) · ".tt keke" (3 por defecto)
function leerPedido(texto) {
  const partes = String(texto || '').trim().split(/\s+/).filter(Boolean)
  const esNum = x => x && /^\d{1,2}$/.test(x)
  let cantidad
  if (partes.length && esNum(partes[partes.length - 1])) cantidad = Number(partes.pop())
  else if (partes.length && esNum(partes[0])) cantidad = Number(partes.shift())
  return {
    consulta: partes.join(' '),
    cantidad: Math.min(MAX_VIDEOS, Math.max(1, cantidad || POR_DEFECTO)),
    pidioCantidad: cantidad !== undefined
  }
}

const pie = v => [v.autor && `@${v.autor}`, v.titulo].filter(Boolean).join(' · ')

const tarjeta = m => card({
  title: 'TIKTOK',
  icon: '🎵',
  intro: m.titulo || 'Aquí tienes tu TikTok',
  fields: [
    m.autor && ['Autor', `@${m.autor}`, '👤'],
    reloj(m.duracion) && ['Duración', reloj(m.duracion), '⏳'],
    m.vistas && ['Vistas', compacto(m.vistas), '👁️'],
    m.likes && ['Likes', compacto(m.likes), '❤️']
  ].filter(Boolean),
  outro: 'SIN MARCA DE AGUA'
})

export default {
  name: 'tiktok',
  aliases: ['tt'],
  description: 'Descarga TikToks por enlace o busca videos (.tt <búsqueda> [cantidad])',
  async run({ sock, from, msg, reply, text, usedPrefix: p }) {
    const opciones = { quoted: msg, mediaUploadTimeoutMs: 10 * 60 * 1000 }
    const link = sacarLink(text)
    const ayuda = () => reply(card({
      title: 'TIKTOK',
      icon: '🎵',
      intro: 'Pásame un enlace o dime qué buscar',
      fields: [
        ['Enlace', `${p}tt https://www.tiktok.com/@usuario/video/123`, '🔗'],
        ['Buscar', `${p}tt gatos (manda 3)`, '🔎'],
        ['Cantidad', `${p}tt gatos 6 (máx. ${MAX_VIDEOS})`, '🔢'],
        ['Tendencias', `${p}tt 6`, '🔥']
      ],
      outro: 'SIN MARCA DE AGUA'
    }))

    if (!String(text || '').trim()) return ayuda()

    // ───── Modo búsqueda (no hay enlace) ─────
    if (!link) {
      const { consulta, cantidad } = leerPedido(text)
      let listos = []
      try {
        const encontrados = await buscarVideos(consulta, cantidad)
        listos = await bajarVarios(encontrados, cantidad)
        if (!listos.length) throw new Error('No pude bajar ninguno de los videos, intenta de nuevo.')

        const intro = consulta ? `Resultados de "${recortar(consulta, 40)}"` : 'Videos en tendencia'
        const cabecera = card({
          title: 'TIKTOK',
          icon: '🎵',
          intro,
          fields: [['Videos', `${listos.length}`, '🎬']],
          outro: 'SIN MARCA DE AGUA'
        })
        const items = listos.map((v, i) => ({
          tipo: 'video',
          ruta: v.ruta,
          caption: i === 0 ? `${cabecera}\n\n1. ${pie(v)}` : `${i + 1}. ${pie(v)}`.slice(0, 200)
        }))
        await enviarAlbum(sock, from, items, msg)
      } catch (e) {
        console.log(`[tiktok] busqueda: ${e.stack || e.message}`)
        await reply(card({
          title: 'TIKTOK',
          icon: '⚠️',
          intro: 'No pude buscar en TikTok',
          lines: [String(e.message).split('\n')[0].slice(0, 200)],
          outro: 'INTENTA DE NUEVO'
        }))
      } finally {
        listos.forEach(l => borrar(l.ruta))
      }
      return
    }

    // ───── Modo enlace ─────
    if (!esLinkTikTok(link)) return ayuda()

    let ruta
    let rutasFotos = []
    try {
      const media = await obtenerMedia(link)
      const caption = tarjeta(media)

      if (media.fotos.length && !media.videos.length) {
        // Publicación de fotos: se mandan juntas en álbum, la tarjeta va en la primera
        const urls = media.fotos.slice(0, MAX_FOTOS)
        rutasFotos = (await Promise.all(urls.map(async url => {
          try {
            const r = path.join(os.tmpdir(), `keke-ttimg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`)
            const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000, headers: { 'User-Agent': UA, Referer: 'https://www.tiktok.com/' } })
            fs.writeFileSync(r, Buffer.from(res.data))
            return r
          } catch { return null }
        }))).filter(Boolean)
        if (!rutasFotos.length) throw new Error('No pude bajar las fotos')
        await enviarAlbum(sock, from, rutasFotos.map((r, i) => ({ tipo: 'image', ruta: r, caption: i === 0 ? caption : undefined })), msg)
        return
      }

      ruta = media.ruta || await bajarVideo(media.videos)
      const pesoMB = fs.statSync(ruta).size / (1024 * 1024)
      if (pesoMB > MAX_VIDEO_MB) {
        await sock.sendMessage(from, { document: { url: ruta }, mimetype: 'video/mp4', fileName: 'tiktok.mp4', caption }, opciones)
      } else {
        await sock.sendMessage(from, { video: { url: ruta }, mimetype: 'video/mp4', caption }, opciones)
      }
    } catch (e) {
      console.log(`[tiktok] ${e.stack || e.message}`)
      await reply(card({
        title: 'TIKTOK',
        icon: '⚠️',
        intro: 'No pude descargar ese TikTok',
        lines: [String(e.message).split('\n')[0].slice(0, 200)],
        outro: 'REVISA EL ENLACE E INTENTA DE NUEVO'
      }))
    } finally {
      borrar(ruta)
      rutasFotos.forEach(borrar)
    }
  }
}
