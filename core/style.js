// Estilo visual de Keke Bot. TODOS los mensajes deben salir de aquí.
import { config } from './config.js'
import { fmt, formatTime } from './utils.js'

export const t = s => `_*~${s}~*_` // títulos y etiquetas
export const v = s => `_*${s}*_` // valores
export const LINE = '━━━━━━━━━━━━━━━'
export const BOX_TOP = '╭─────────────╮'
export const BOX_BOTTOM = '╰─────────────╯'
export const SEPARATORS = ['★', '.✦ ݁˖']

export const STARS = `┆　┆　┆　┆　┆
┆　┆  ࣪ ˖☆ ࣪⭑┆ ݁˖ .☆ . ݁ ˖ 
☆⊹ ࣪ ┆ ˖ ࣪　⊹ ࣪ ★ ⋆.˚  ⊹ ࣪
   ࣪ ˖⋆˚★ ₊ ⊹　  ࣪˖ ࣪ ₊  ࣪ ˖　
. ݁　⊹ ࣪ ˖　　　  ࣪ ˖
　　.  ݁　　　  ݁
　　. `

export const money = (n, sign = '') => `${sign}${fmt(n)} ${config.currency}`
export const note = (text, emoji = '') => `☆ ${t(text)} ${emoji}`.trimEnd()

/**
 * Tarjeta estándar para respuestas de comandos.
 * fields: [[etiqueta, valor, emoji]]   lines: líneas extra ya formateadas
 */
export function card({ title, icon = '✰', intro, fields = [], lines = [], outro }) {
  const out = [`${t(title)} ${icon}`, '']
  if (intro) out.push(`「✿」${t(intro)}`, '')

  const body = [
    ...fields.map(([label, value, emoji = '']) => `> ${t(label)} » ${v(value)} ${emoji}`.trimEnd()),
    ...lines.map(l => `> ${l}`)
  ]
  if (body.length) out.push(...body, '')

  out.push(SEPARATORS[1])
  if (outro) out.push(t(outro))
  out.push(`${t(config.botName.toUpperCase())} 💚`)
  return out.join('\n')
}

export const cooldownCard = (title, ms, intro = '¡Aún no puedes!') =>
  card({
    title,
    intro,
    fields: [['Espera', formatTime(ms), '⏳']],
    outro: 'VUELVE EN UN RATITO'
  })

export const denied = text => card({ title: 'AVISO', icon: '⚠️', intro: text, outro: 'NO PUEDES USAR ESTO AQUÍ' })
