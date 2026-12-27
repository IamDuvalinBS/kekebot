// Conversión a stickers con ffmpeg (no necesita librerías de imagen)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'

let ffmpegPath = 'ffmpeg'
try {
  const p = (await import('ffmpeg-static')).default
  if (p && fs.existsSync(p)) ffmpegPath = p
} catch {} // en Termux se usa el ffmpeg del sistema

const LIMITE = 1000 * 1024

export const ffmpeg = args => new Promise((resolve, reject) => {
  execFile(ffmpegPath, ['-nostdin', '-y', ...args], { timeout: 180_000, maxBuffer: 5e6 }, (err, _out, stderr) => {
    if (!err) return resolve(stderr)
    reject(new Error(err.code === 'ENOENT' ? 'ffmpeg no está instalado' : String(stderr).trim().split('\n').slice(-2).join(' ')))
  })
})

export async function conTemporal(fn) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'stk-'))
  try {
    return await fn(name => path.join(dir, name))
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

const esWebp = b => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP'
export const esAnimado = b => esWebp(b) && b.subarray(0, 200).includes('ANIM')
export const esVideo = b =>
  b.toString('ascii', 0, 4) === 'GIF8' || b.toString('ascii', 4, 8) === 'ftyp' || b.readUInt32BE(0) === 0x1a45dfa3

const chunk = (type, data) => {
  const head = Buffer.alloc(8)
  head.write(type)
  head.writeUInt32LE(data.length, 4)
  return Buffer.concat([head, data, Buffer.alloc(data.length % 2)])
}

// Pone el nombre del paquete y el autor dentro del WebP
export function conExif(webp, pack, autor) {
  if (!esWebp(webp)) throw new Error('El resultado no es un WebP válido')
  const parts = []
  for (let o = 12; o + 8 <= webp.length;) {
    const size = webp.readUInt32LE(o + 4)
    const end = o + 8 + size + (size % 2)
    if (!['EXIF', 'XMP '].includes(webp.toString('ascii', o, o + 4))) parts.push(webp.subarray(o, end))
    o = end
  }
  let body = Buffer.concat(parts)
  if (body.toString('ascii', 0, 4) === 'VP8X') {
    body[8] = (body[8] | 0x08) & ~0x04
  } else {
    const vp8x = Buffer.alloc(10)
    vp8x[0] = 0x18
    vp8x.writeUIntLE(511, 4, 3)
    vp8x.writeUIntLE(511, 7, 3)
    body = Buffer.concat([chunk('VP8X', vp8x), body])
  }
  const json = Buffer.from(JSON.stringify({
    'sticker-pack-id': crypto.randomBytes(16).toString('hex'),
    'sticker-pack-name': pack,
    'sticker-pack-publisher': autor,
    emojis: ['💚']
  }))
  const head = Buffer.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x41, 0x57, 7, 0, 0, 0, 0, 0, 0x16, 0, 0, 0])
  head.writeUInt32LE(json.length, 14)
  const all = Buffer.concat([body, chunk('EXIF', Buffer.concat([head, json]))])
  const riff = Buffer.alloc(12)
  riff.write('RIFF')
  riff.writeUInt32LE(all.length + 4, 4)
  riff.write('WEBP', 8)
  return Buffer.concat([riff, all])
}

export async function crearSticker(buffer, { pack = '💚 KEKE BOT', autor = '', segundos = 10 } = {}) {
  if (esAnimado(buffer)) return conExif(buffer, pack, autor)
  const video = esVideo(buffer)
  return conTemporal(async tmp => {
    await fs.promises.writeFile(tmp('in'), buffer)
    // Los videos largos empiezan con menos calidad para no convertirlos dos veces
    const todos = [[12, 50], [10, 35], [8, 20], [5, 10]]
    const ajustes = video ? todos.slice(segundos > 20 ? 2 : segundos > 10 ? 1 : 0) : [[0, 80]]
    let out
    for (const [fps, q] of ajustes) {
      const filtro = [
        fps && `fps=${fps}`,
        'scale=512:512:force_original_aspect_ratio=decrease',
        'format=rgba',
        'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0'
      ].filter(Boolean).join(',')
      await ffmpeg([
        ...(video ? ['-t', String(segundos)] : []), '-i', tmp('in'), '-vf', filtro, '-an',
        ...(video ? ['-loop', '0'] : ['-frames:v', '1']),
        '-c:v', video ? 'libwebp_anim' : 'libwebp', '-q:v', String(q), '-compression_level', '2', tmp('out.webp')
      ])
      out = await fs.promises.readFile(tmp('out.webp'))
      if (out.length <= LIMITE) return conExif(out, pack, autor)
    }
    throw new Error('El video pesa demasiado, prueba con uno más corto')
  })
}
