import 'dotenv/config'

// ═════════ AJUSTES PRINCIPALES (edita aquí) ═════════
// Si existe una variable de entorno con el mismo nombre, esa tiene prioridad.
// ═════════ MONGODB (siempre se leen de aquí, NO de .env ni de variables de entorno) ═════════
const MONGO_USER = 'itspizzamc_db_user'
const MONGO_PASS = 'Kekebot67'
const MONGO_HOST = 'cluster0.i5bryqz.mongodb.net'
const MONGO_URI = `mongodb+srv://${encodeURIComponent(MONGO_USER)}:${encodeURIComponent(MONGO_PASS)}@${MONGO_HOST}/?retryWrites=true&w=majority`

const DEFAULTS = {
  DB_NAME: 'kekebot',
  PAIRING_NUMBER: '', // número del bot con código de país, sin + (ej: 521234567890). Vacío = lo pregunta en consola
  OWNERS_EXTRA: '', // owners extra (sin tocar el código), números separados por coma
  DUENOS_EXTRA: '', // dueños extra (sin tocar el código), números separados por coma
  PREFIXES: ['.', '!', '#', '/', '$'], // el primero es el principal (se muestra en el menú)
  BOT_TZ: 'America/Mexico_City',
  GEMINI_API_KEY: 'AQ.Ab8RN6LC_yx6mepOZnS_kJx_yXqzHcq_ty8-gK4YfrJjeLoTIw', // clave de Google AI Studio (opcional). Mejor ponla como variable de entorno, no aquí
  GEMINI_MODEL: '', // opcional: fuerza un modelo de Gemini. Vacío = elige uno solo
  GROQ_API_KEY: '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', // clave de console.groq.com (empieza con gsk_). Si existe, la IA usa Groq en vez de Gemini. Mejor como variable de entorno
  DEPLOY_HOOK: '', // URL "Deploy Hook" de Render (Settings > Deploy Hook). La usa el comando .update en Render
  WEB_URL: 'https://mamboweb.iamduvalin-43c.workers.dev', // página donde se gana el premium
  KEKE_WEB_KEY: '', // API key (mb_...) de la página. Obligatoria para el premium
  GROQ_MODEL: 'openai/gpt-oss-120b', // opcional: fuerza un modelo de Groq. Vacío = llama-3.3-70b-versatile (y llama-3.1-8b-instant de respaldo)
}

// ═════════ BOTONES DEL MENÚ (dejas vacío = ese botón no aparece) ═════════
const LINKS = {
  channel: 'https://whatsapp.com/channel/0029Vb9mrIOChq6L7AS9tw2q', // 📢 CANAL OFICIAL
  community: 'https://chat.whatsapp.com/DnWYpCBy9Eh1jTNiCSZ3LG', // 🧸 Comunidad
  group: 'https://chat.whatsapp.com/Lj5Mucfb2xGIrITsPVjFeF?s=cl&p=a&iam=2', // 🌺 Grupo oficial
  web: '' // ⚙️ Nuestra página
}
const SIGNATURE = '~ Team Keke 💚 ˓ˋ🐱ˊ˒' // firma que sale bajo el título del menú
const CHANNEL_NAME = 'Keke Bot • Canal Oficial' // texto de "Reenviado de ..."

// ════════════════════════════════════════════════════

// ═════════ RANGOS ═════════
// DUEÑOS: rango más alto, pueden usar TODO (comandos de dueños y de owners).
// OWNERS: rango medio, administran el bot pero NO usan los comandos exclusivos de dueños.
// Cada persona puede ser número (@s.whatsapp.net) o ID interno (@lid). Cada comando elige su nivel con `owner: true` o `dueno: true`.
const DUENOS = [
  '5219613627169@s.whatsapp.net',
  '155345393565872@lid',
  '573019409307@s.whatsapp.net',
  '188639879372966@lid',
  '528719632704@s.whatsapp.net'
]
const OWNERS = [
  '50497028285@s.whatsapp.net',
  '595981286874@s.whatsapp.net' // Keke
]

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
  duenos: [...DUENOS, ...env('DUENOS_EXTRA').split(',').map(n => n.trim()).filter(Boolean)],
  owners: [...OWNERS, ...env('OWNERS_EXTRA').split(',').map(n => n.trim()).filter(Boolean)],
  pairingNumber: env('PAIRING_NUMBER').replace(/\D/g, ''),
  mongoUri: MONGO_URI, // fija: ignora la variable de entorno MONGO_URI
  dbName: env('DB_NAME'),
  timezone: env('BOT_TZ'),
  deployHook: env('DEPLOY_HOOK').trim(),
  geminiKey: env('GEMINI_API_KEY').trim(),
  geminiModel: env('GEMINI_MODEL').trim(),
  groqKey: env('GROQ_API_KEY').trim(),
  groqModel: env('GROQ_MODEL').trim(),
  webUrl: env('WEB_URL').replace(/\/+$/, ''),
  webKey: (env('KEKE_WEB_KEY') || '').trim(),
  port: Number(process.env.PORT) || 3000,
  publicUrl: (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || '').replace(/\/$/, ''), // para el auto-ping en Render
  isRender: Boolean(process.env.RENDER),
  logLevel: process.env.LOG_LEVEL || 'info',
  hotReload: process.env.HOT_RELOAD === 'true'
}
