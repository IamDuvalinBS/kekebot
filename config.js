import 'dotenv/config'

export const config = {
  botName: 'Keke Bot',
  version: '1.0',
  currency: 'Kekecoins',
  currencyEmoji: '🪙',
  prefix: process.env.PREFIX || '.',
  owners: (process.env.OWNERS || '').split(',').map(n => n.trim()).filter(Boolean),
  pairingNumber: (process.env.PAIRING_NUMBER || '').replace(/\D/g, ''),
  mongoUri: process.env.MONGO_URI,
  dbName: process.env.DB_NAME || 'kekebot',
  timezone: process.env.BOT_TZ || 'America/Mexico_City',
  port: Number(process.env.PORT) || 3000,
  logLevel: process.env.LOG_LEVEL || 'info',
  hotReload: process.env.HOT_RELOAD === 'true'
}
