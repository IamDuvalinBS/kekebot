import mongoose from 'mongoose'
import { config } from './config.js'
import { logger } from './logger.js'

const { Schema } = mongoose

// ───── Usuarios ─────
const userSchema = new Schema(
  {
    jid: { type: String, required: true, unique: true },
    name: String,
    coins: { type: Number, default: 0 },
    premium: { type: Boolean, default: false },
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

export const User = mongoose.models.User || mongoose.model('User', userSchema)
export const Waifu = mongoose.models.Waifu || mongoose.model('Waifu', waifuSchema)
export const Spawn = mongoose.models.Spawn || mongoose.model('Spawn', spawnSchema)
export const Game = mongoose.models.Game || mongoose.model('Game', gameSchema)
export const ThingImage = mongoose.models.ThingImage || mongoose.model('ThingImage', thingImageSchema)

export async function connectDB() {
  await mongoose.connect(config.mongoUri, { dbName: config.dbName })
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
