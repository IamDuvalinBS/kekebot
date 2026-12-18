// Botones del menú (réplica del bot Maxi): Canal, Comunidad, Grupo y Página dentro del desplegable "Nuestras redes".
import { config } from './config.js'

export const BOTONES_FUERA_DEL_DESPLEGABLE = 1
export const NODO_BIZ = {
  tag: 'biz',
  attrs: {},
  content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] }]
}

const normalizarUrl = url => {
  const limpio = String(url || '').trim()
  if (!limpio) return ''
  return /^https?:\/\//i.test(limpio) ? limpio : `https://${limpio.replace(/^\/+/, '')}`
}

const urlBtn = (texto, url) => ({
  name: 'cta_url',
  buttonParamsJson: JSON.stringify({ display_text: texto, url, merchant_url: url })
})

export function botonesDelMenu() {
  const { channel, community, group, web } = config.links
  return [
    ['📢 CANAL OFICIAL', channel],
    ['🧸 Comunidad', community],
    ['🌺 Grupo oficial', group],
    ['⚙️ Nuestra página', web]
  ]
    .map(([texto, url]) => [texto, normalizarUrl(url)])
    .filter(([, url]) => url)
    .map(([texto, url]) => urlBtn(texto, url))
}

// Un solo botón que abre el canal oficial (bienvenida, despedida...)
export function botonCanal(texto = '💬 Mensaje') {
  const url = normalizarUrl(config.links.channel)
  return url ? [urlBtn(texto, url)] : []
}

export function parametrosDelDesplegable(botones) {
  if (botones.length <= BOTONES_FUERA_DEL_DESPLEGABLE + 1) return ''
  return JSON.stringify({
    bottom_sheet: {
      in_thread_buttons_limit: BOTONES_FUERA_DEL_DESPLEGABLE + 1,
      divider_indices: [...botones.keys()].slice(BOTONES_FUERA_DEL_DESPLEGABLE).concat(999),
      list_title: 'Redes oficiales',
      button_title: '🔗 Nuestras redes'
    }
  })
}
