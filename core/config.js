import 'dotenv/config'

// ═════════ MONGODB (edita aquí) ═════════
// Estos datos YA NO se leen del .env ni de variables de entorno: solo de este archivo.
// (Repo PRIVADO, porque aquí va la contraseña.) La contraseña se codifica sola, puede tener símbolos.
const MONGO_USER = 'TU_USUARIO'
const MONGO_PASS = 'TU_CONTRASEÑA'
const MONGO_HOST = 'cluster0.xxxxx.mongodb.net' // el host de tu cluster de Atlas
const MONGO_URI = `mongodb+srv://${encodeURIComponent(MONGO_USER)}:${encodeURIComponent(MONGO_PASS)}@${MONGO_HOST}/?retryWrites=true&w=majority`

// ═════════ AJUSTES PRINCIPALES (edita aquí) ═════════
// Si existe una variable de entorno con el mismo nombre, esa tiene prioridad (menos MONGO_URI).
const DEFAULTS = {
  DB_NAME: 'kekebot',
  PAIRING_NUMBER: '', // número del bot con código de país, sin + (ej: 521234567890). Vacío = lo pregunta en consola
  OWNERS: '', // números owner separados por coma
  PREFIXES: ['.', '!', '#', '/', '$'], // el primero es el principal (se muestra en el menú)
  BOT_TZ: 'America/Mexico_City',
  GEMINI_API_KEY: '', // clave de Google AI Studio (opcional). Mejor ponla como variable de entorno, no aquí
  GEMINI_MODEL: '', // opcional: fuerza un modelo de Gemini. Vacío = elige uno solo
  GROQ_API_KEY: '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', // clave de console.groq.com (empieza con gsk_). Si existe, la IA usa Groq en vez de Gemini. Mejor como variable de entorno
  GROQ_MODEL: '' // opcional: fuerza un modelo de Groq. Vacío = llama-3.3-70b-versatile (y llama-3.1-8b-instant de respaldo)
}

// ═════════ BOTONES DEL MENÚ (dejas vacío = ese botón no aparece) ═════════
const LINKS = {
  channel: 'https://whatsapp.com/channel/0029VbEYaIq5vKAGf9npnX2J', // 📢 CANAL OFICIAL
  community: 'https://chat.whatsapp.com/HRbT0RRDwZu1bgVAWGoBkD', // 🧸 Comunidad
  group: '', // 🌺 Grupo oficial
  web: '' // ⚙️ Nuestra página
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
  mongoUri: MONGO_URI, // fija: ignora .env y variables de entorno
  dbName: env('DB_NAME'),
  timezone: env('BOT_TZ'),
  geminiKey: env('GEMINI_API_KEY').trim(),
  geminiModel: env('GEMINI_MODEL').trim(),
  groqKey: env('GROQ_API_KEY').trim(),
  groqModel: env('GROQ_MODEL').trim(),
  port: Number(process.env.PORT) || 3000,
  publicUrl: (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || '').replace(/\/$/, ''), // para el auto-ping en Render
  isRender: Boolean(process.env.RENDER),
  logLevel: process.env.LOG_LEVEL || 'info',
  hotReload: process.env.HOT_RELOAD === 'true'
}
