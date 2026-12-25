import mongoose from 'mongoose'
import { config } from './config.js'
import { logger } from './logger.js'

const { Schema } = mongoose

// ───── Usuarios ─────
const userSchema = new Schema(
  {
    jid: { type: String, required: true, unique: true },
    name: String,
    coins: { type: Number, default: 0 }, // dinero en mano (lo único que se puede robar)
    bank: { type: Number, default: 0 }, // dinero en el banco (a salvo de .rob)
    tickets: { type: Number, default: 0 }, // tickets para .bomkes
    rings: { type: Number, default: 0 }, // Keke Anillo (para .marry)
    bio: { type: String, default: '' },
    birthday: { type: String, default: '' }, // 'DD/MM'
    marriedTo: { type: String, default: null },
    marriedAt: { type: Date, default: null },
    aiStrikes: { type: Number, default: 0 }, // advertencias de la IA
    aiBlocked: { type: Boolean, default: false }, // IA bloqueada por abuso
    afk: {
      since: { type: Number, default: 0 },
      reason: { type: String, default: '' }
    },
    premium: { type: Boolean, default: false },
    xp: { type: Number, default: 0 },
    streak: { type: Number, default: 0 },
    lastDaily: { type: Number, default: 0 },
    lastNavidad: { type: Number, default: 0 }, // año en que reclamó
    cooldowns: { type: Map, of: Number, default: {} }, // clave -> timestamp de fin
    items: { type: Map, of: Number, default: {} }, // tienda: id -> nivel
    things: { type: Map, of: Number, default: {} } // cosas de .rk: id -> cantidad
  },
  { timestamps: true }
)

// ───── Personajes (catálogo del gacha). owner = null → disponible ─────
const waifuSchema = new Schema(
  {
    tag: { type: String, unique: true },
    name: String,
    source: { type: String, default: 'Desconocido' },
    image: String,
    postId: Number,
    rarity: String,
    rank: { type: Number, default: 0 },
    owner: { type: String, default: null, index: true },
    claimedAt: Date
  },
  { timestamps: true }
)

// ───── Aparición activa por chat (expira sola) ─────
const spawnSchema = new Schema({
  chat: { type: String, unique: true },
  kind: String, // 'waifu' | 'thing'
  ref: String,
  expiresAt: { type: Date, index: { expires: 0 } }
})

// ───── Partidas de blackjack en curso ─────
const gameSchema = new Schema({
  jid: { type: String, unique: true },
  bet: Number,
  player: [String],
  dealer: [String],
  expiresAt: Date
})

// ───── Imágenes ya buscadas de las cosas de .rk (caché) ─────
const thingImageSchema = new Schema({
  id: { type: String, unique: true },
  url: String
})

// ───── Ajustes por grupo (bot on/off, silenciados, baneados) ─────
const chatSchema = new Schema({
  jid: { type: String, required: true, unique: true },
  botOff: { type: Boolean, default: false },
  aiOff: { type: Boolean, default: false }, // IA apagada en este grupo (.ia off)
  antilink: { type: Boolean, default: false }, // expulsa a quien mande enlaces de otros grupos (.antilink on)
  nsfw: { type: Boolean, default: false }, // reacciones NSFW activas en este grupo (.nsfw on)
  welcome: { type: Boolean, default: false }, // bienvenida activa (.welcome on)
  goodbye: { type: Boolean, default: false }, // despedida activa (.goodbye on)
  welcomeText: { type: String, default: undefined }, // mensaje de bienvenida personalizado (.setwelcome)
  goodbyeText: { type: String, default: undefined }, // mensaje de despedida personalizado (.setgoodbye)
  muted: { type: [String], default: undefined },
  banned: { type: [String], default: undefined }
})

// ───── Advertencias (.warn) ─────
export const MAX_WARNS = 3 // al llegar aquí, se expulsa
const warnSchema = new Schema({
  chat: String,
  jid: String,
  count: { type: Number, default: 0 },
  lastReason: String
})
warnSchema.index({ chat: 1, jid: 1 }, { unique: true })

// ───── Propuestas de matrimonio pendientes (expiran solas) ─────
const proposalSchema = new Schema({
  from: { type: String, unique: true },
  to: String,
  chat: String,
  expiresAt: { type: Date, index: { expires: 0 } }
})

// ───── Foto/gif/video de perfil personalizado (.setpfp) ─────
const pfpSchema = new Schema(
  {
    jid: { type: String, unique: true },
    data: Buffer,
    mime: String,
    video: { type: Boolean, default: false },
    gif: { type: Boolean, default: false }
  },
  { timestamps: true }
)

// ───── Objetivos de .bomkes destruidos (se reconstruyen solos) ─────
const bombTargetSchema = new Schema({
  id: { type: Number, unique: true },
  downUntil: Date,
  by: String
})

export const User = mongoose.models.User || mongoose.model('User', userSchema)
export const Waifu = mongoose.models.Waifu || mongoose.model('Waifu', waifuSchema)
export const Spawn = mongoose.models.Spawn || mongoose.model('Spawn', spawnSchema)
export const Game = mongoose.models.Game || mongoose.model('Game', gameSchema)
export const ThingImage = mongoose.models.ThingImage || mongoose.model('ThingImage', thingImageSchema)
export const Chat = mongoose.models.Chat || mongoose.model('Chat', chatSchema)
export const Warn = mongoose.models.Warn || mongoose.model('Warn', warnSchema)
export const Proposal = mongoose.models.Proposal || mongoose.model('Proposal', proposalSchema)
export const Pfp = mongoose.models.Pfp || mongoose.model('Pfp', pfpSchema)
export const BombTarget = mongoose.models.BombTarget || mongoose.model('BombTarget', bombTargetSchema)

export async function connectDB() {
  // Pool pequeño: Render gratis (512 MB) y Termux no necesitan decenas de conexiones
  await mongoose.connect(config.mongoUri, {
    dbName: config.dbName,
    maxPoolSize: 8,
    minPoolSize: 1,
    serverSelectionTimeoutMS: 15_000,
    socketTimeoutMS: 45_000,
    autoIndex: true
  })
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB desconectado (se reconecta solo)'))
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconectado'))
  logger.info('MongoDB conectado')
}

export async function getUser(jid, name) {
  const user = await User.findOneAndUpdate(
    { jid },
    { $setOnInsert: { jid } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  )
  if (name && user.name !== name) {
    user.name = name
    await user.save()
  }
  return user
}

// Operaciones atómicas (para apuestas): evitan gastar dos veces el mismo dinero
export const takeCoins = (jid, amount) =>
  User.findOneAndUpdate({ jid, coins: { $gte: amount } }, { $inc: { coins: -amount } }, { new: true })

export const addCoins = (jid, amount) =>
  User.findOneAndUpdate({ jid }, { $inc: { coins: amount } }, { new: true })

// ───── Ajustes por grupo (caché de 30 s para no consultar Mongo en cada mensaje) ─────
const chatCache = new Map()

export async function getChat(jid) {
  const hit = chatCache.get(jid)
  if (hit && Date.now() - hit.at < 30_000) return hit.doc
  const doc = (await Chat.findOne({ jid }).lean()) || { jid, botOff: false }
  chatCache.set(jid, { doc, at: Date.now() })
  return doc
}

export async function updateChat(jid, update) {
  const doc = await Chat.findOneAndUpdate({ jid }, update, { upsert: true, new: true }).lean()
  chatCache.set(jid, { doc, at: Date.now() })
  return doc
}
