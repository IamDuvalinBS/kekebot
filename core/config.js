import 'dotenv/config'

// ═════════ AJUSTES PRINCIPALES (edita aquí) ═════════
// Si existe una variable de entorno con el mismo nombre, esa tiene prioridad.
const DEFAULTS = {
  MONGO_URI:
    '',
  DB_NAME: 'kekebot',
  PAIRING_NUMBER: '', // número del bot con código de país, sin + (ej: 521234567890). Vacío = lo pregunta en consola
  OWNERS: '', // números owner separados por coma
  PREFIXES: ['.', '!', '#', '/', '$'], // el primero es el principal (se muestra en el menú)
  BOT_TZ: 'America/Mexico_City'
}

// ═════════ BOTONES DEL MENÚ (dejas vacío = ese botón no aparece) ═════════
const LINKS = {
  channel: 'https://whatsapp.com/channel/0029Vb92LdaCnA7rdqUbdw38', // 📢 CANAL OFICIAL
  community: 'https://chat.whatsapp.com/DnWYpCBy9Eh1jTNiCSZ3LG', // 🧸 Comunidad
  group: 'https://chat.whatsapp.com/DJO1MLxgRqpFx8N81bSbEF?s=cl&p=a&mlu=4&ilr=4', // 🌺 Grupo oficial
  web: 'https://mamboweb.iamduvalin-43c.workers.dev?v=5' // ⚙️ Nuestra página
}
const SIGNATURE = '~ Team Keke 💚 ˓ˋ🐱ˊ˒' // firma que sale bajo el título del menú
const CHANNEL_NAME = 'Keke Bot • Canal Oficial' // texto de "Reenviado de ..."

// ════════════════════════════════════════════════════

const env = key => process.env[key] || DEFAULTS[key]
// En variables de entorno: BOT_PREFIX=". ! # /" (separados por espacio)
const prefixList = (process.env.BOT_PREFIX ? process.env.BOT_PREFIX.split(/\s+/) : DEFAULTS.PREFIXES).filter(Boolean)

export const config = {
  botName: 'Keke Bot',
  version: '1.0',
  links: LINKS,
  signature: SIGNATURE,
  channelName: CHANNEL_NAME,
  currency: 'Kekecoins',
  currencyEmoji: '🪙',
  prefix: prefixList[0],
  prefixes: [...prefixList].sort((a, b) => b.length - a.length),
  owners: env('OWNERS').split(',').map(n => n.trim()).filter(Boolean),
  pairingNumber: env('PAIRING_NUMBER').replace(/\D/g, ''),
  mongoUri: env('MONGO_URI'),
  dbName: env('DB_NAME'),
  timezone: env('BOT_TZ'),
  port: Number(process.env.PORT) || 3000,
  logLevel: process.env.LOG_LEVEL || 'info',
  hotReload: process.env.HOT_RELOAD === 'true'
}
