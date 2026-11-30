import mongoose from 'mongoose'
import { config } from './config.js'
import { logger } from './logger.js'

const userSchema = new mongoose.Schema(
  {
    jid: { type: String, required: true, unique: true },
    name: String,
    coins: { type: Number, default: 0 },
    premium: { type: Boolean, default: false },
    streak: { type: Number, default: 0 },
    lastDaily: { type: Number, default: 0 },
    lastNavidad: { type: Number, default: 0 }, // año en que reclamó
    cooldowns: { type: Map, of: Number, default: {} }, // clave -> timestamp de fin
    items: { type: Map, of: Number, default: {} } // id del item -> nivel
  },
  { timestamps: true }
)

export const User = mongoose.models.User || mongoose.model('User', userSchema)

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
