// .tiktok / .tt → descarga videos (sin marca de agua) y fotos de TikTok. Todo en este archivo.
// Motores (en orden): tikwm (GET/POST, dos dominios) → btch-downloader.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import axios from 'axios'
import { card } from '../../core/style.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const TIKWM = ['https://www.tikwm.com', 'https://tikwm.com']
const MAX_VIDEO_MB = 100 // por encima va como documento
const MAX_FOTOS = 10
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
          headers: { ...cabeceras, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, timeout: 25000
        })
      : await axios.get(`${base}/api/`, { params: { url: link, hd: 1 }, headers: cabeceras, timeout: 25000 })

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

async function obtenerMedia(link) {
  const fallos = []
  for (const [nombre, fn] of [['tikwm', mediaConTikwm], ['btch', mediaConBtch]]) {
    try {
      return await fn(link)
    } catch (e) {
      fallos.push(`${nombre}: ${String(e.message).split('\n')[0]}`)
    }
  }
  throw new Error(fallos.join(' | '))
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
      return ruta
    } catch (e) {
      ultimo = e
      borrar(ruta)
    }
  }
  throw ultimo || new Error('No pude bajar el video')
}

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
  description: 'Descarga videos y fotos de TikTok sin marca de agua',
  async run({ sock, from, msg, reply, text, usedPrefix: p }) {
    const link = sacarLink(text)

    if (!link || !esLinkTikTok(link)) {
      return reply(card({
        title: 'TIKTOK',
        icon: '🎵',
        intro: 'Pásame un enlace de TikTok',
        fields: [['Uso', `${p}tt https://www.tiktok.com/@usuario/video/123`, '💡']],
        outro: 'SIN MARCA DE AGUA'
      }))
    }

    let ruta
    try {
      const media = await obtenerMedia(link)
      const caption = tarjeta(media)
      const opciones = { quoted: msg, mediaUploadTimeoutMs: 10 * 60 * 1000 }

      if (media.fotos.length && !media.videos.length) {
        // Publicación de fotos: se mandan las primeras, la tarjeta va en la primera
        for (const [i, url] of media.fotos.slice(0, MAX_FOTOS).entries()) {
          await sock.sendMessage(from, { image: { url }, ...(i === 0 ? { caption } : {}) }, opciones)
        }
        return
      }

      ruta = await bajarVideo(media.videos)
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
    }
  }
}
