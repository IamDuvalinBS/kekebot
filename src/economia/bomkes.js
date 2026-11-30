import { card, usage, money, t } from '../../core/style.js'
import { rand, formatTime } from '../../core/utils.js'
import { User, BombTarget, addCoins } from '../../core/database.js'

// Objetivos de .bomkes. Agrega o quita líneas libremente (el id se asigna solo).
//   chance → probabilidad de destruirlo   min/max → premio   down → minutos que tarda en reconstruirse
const PLANETS = [
  { name: 'Mercurio', emoji: '🌑', chance: 0.8, min: 8_000, max: 14_000 },
  { name: 'Venus', emoji: '🟠', chance: 0.75, min: 10_000, max: 18_000 },
  { name: 'Marte', emoji: '🔴', chance: 0.7, min: 14_000, max: 24_000 },
  { name: 'Júpiter', emoji: '🟤', chance: 0.62, min: 20_000, max: 34_000 },
  { name: 'Saturno', emoji: '🪐', chance: 0.55, min: 28_000, max: 45_000 },
  { name: 'Urano', emoji: '🔵', chance: 0.5, min: 35_000, max: 55_000 },
  { name: 'Neptuno', emoji: '🌀', chance: 0.45, min: 45_000, max: 70_000 },
  { name: 'Plutón', emoji: '❄️', chance: 0.4, min: 55_000, max: 85_000 },
  { name: 'Kepler-22b', emoji: '🌊', chance: 0.35, min: 70_000, max: 110_000 },
  { name: 'Gliese 581', emoji: '🔥', chance: 0.3, min: 90_000, max: 140_000 },
  { name: 'Keke Prime', emoji: '💚', chance: 0.25, min: 120_000, max: 180_000 },
  { name: 'Nibiru', emoji: '☄️', chance: 0.2, min: 150_000, max: 250_000 }
]

const KEKES = [
  { name: 'Keke Pirata', emoji: '🏴‍☠️', chance: 0.78, min: 9_000, max: 16_000 },
  { name: 'Keke Ninja', emoji: '🥷', chance: 0.72, min: 12_000, max: 20_000 },
  { name: 'Keke Mago', emoji: '🧙', chance: 0.66, min: 16_000, max: 28_000 },
  { name: 'Keke Robot', emoji: '🤖', chance: 0.6, min: 22_000, max: 38_000 },
  { name: 'Keke Alien', emoji: '👽', chance: 0.54, min: 30_000, max: 50_000 },
  { name: 'Keke Vampiro', emoji: '🧛', chance: 0.48, min: 40_000, max: 62_000 },
  { name: 'Keke Zombi', emoji: '🧟', chance: 0.42, min: 50_000, max: 78_000 },
  { name: 'Keke Dragón', emoji: '🐲', chance: 0.36, min: 65_000, max: 100_000 },
  { name: 'Keke Fantasma', emoji: '👻', chance: 0.3, min: 85_000, max: 130_000 },
  { name: 'Keke Demonio', emoji: '😈', chance: 0.26, min: 105_000, max: 160_000 },
  { name: 'Keke Rey', emoji: '🤴', chance: 0.22, min: 130_000, max: 200_000 },
  { name: 'Keke Supremo', emoji: '👑', chance: 0.18, min: 160_000, max: 260_000 }
]

const build = (list, kind) =>
  list.map((t, i) => ({ ...t, kind, down: 30 + i * 20 })) // más difícil = tarda más en reconstruirse

const PLANET_LIST = build(PLANETS, 'planeta')
const KEKE_LIST = build(KEKES, 'keke')
const TARGETS = [...PLANET_LIST, ...KEKE_LIST].map((t, i) => ({ ...t, id: i + 1 }))

const clean = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

// Busca por número (1-24) o por nombre (también parcial: "ninja", "saturno")
function findTarget(query) {
  const q = clean(query)
  if (!q) return null
  if (/^\d+$/.test(q)) return TARGETS.find(t => t.id === Number(q)) || null
  const exact = TARGETS.find(t => clean(t.name) === q)
  if (exact) return exact
  const partial = TARGETS.filter(t => clean(t.name).includes(q))
  return partial.length === 1 ? partial[0] : null // si hay varios parecidos, pide ser más específico
}

const k = n => `${Math.round(n / 1000)}k`

const line = (tg, down) =>
  down
    ? `💥 ${tg.id}. ${tg.name} » reconstruyéndose (${formatTime(down - Date.now())})`
    : `${tg.emoji} ${tg.id}. ${tg.name} » ${Math.round(tg.chance * 100)}% » ${k(tg.min)}-${k(tg.max)}`

const FAIL = [
  'La bomba cayó en el espacio vacío',
  'El escudo desvió tu ataque',
  'Tu misil explotó antes de tiempo',
  'Fallaste por un pelito'
]

export default {
  name: 'bomkes',
  aliases: ['bomb', 'kekebom', 'bombardear', 'bombkes'],
  description: 'Bombardea planetas y Kekes con tickets 💣',
  async run({ args, user, sender, reply, usedPrefix: p }) {
    const downs = new Map(
      (await BombTarget.find({ downUntil: { $gt: new Date() } }).lean()).map(d => [d.id, d.downUntil.getTime()])
    )

    // ───── Sin argumentos: lista de objetivos disponibles ─────
    if (!args.length) {
      const lines = [
        `${t('PLANETAS')} 🪐`,
        ...PLANET_LIST.map(tg => line(tg, downs.get(tg.id))),
        '',
        `${t('KEKES')} 🐱`,
        ...KEKE_LIST.map(tg => line(tg, downs.get(tg.id))),
        '',
        `${t('Formato')} » % de éxito » premio`,
        `${t('Bombardear')} » ${p}bomkes <número>`
      ]
      return reply(
        card({
          title: 'BOMKES',
          icon: '💣',
          intro: `Tienes ${user.tickets || 0} ticket(s) 🎟️`,
          lines,
          outro: 'CADA BOMBA CUESTA 1 TICKET'
        })
      )
    }

    // ───── Bombardear ─────
    const target = findTarget(args.join(' '))
    if (!target) return reply(usage('BOMKES', `${p}bomkes <número o nombre>`, `${p}bomkes 5  /  ${p}bomkes saturno`))

    const down = downs.get(target.id)
    if (down) {
      return reply(
        card({
          title: 'BOMKES',
          icon: '💣',
          intro: `${target.name} ya fue destruido`,
          fields: [['Vuelve en', formatTime(down - Date.now()), '⏳']],
          outro: 'ELIGE OTRO OBJETIVO'
        })
      )
    }

    const paid = await User.findOneAndUpdate({ jid: sender, tickets: { $gte: 1 } }, { $inc: { tickets: -1 } }, { new: true })
    if (!paid) {
      return reply(
        card({
          title: 'BOMKES',
          icon: '💣',
          intro: 'No tienes tickets 🎟️',
          fields: [['Consíguelos', `en ${p}rw y ${p}rk (1%)`, '🍀']],
          outro: 'LA SUERTE ES TUYA'
        })
      )
    }

    if (Math.random() < target.chance) {
      const reward = rand(target.min, target.max)
      const after = await addCoins(sender, reward)
      await BombTarget.updateOne(
        { id: target.id },
        { $set: { downUntil: new Date(Date.now() + target.down * 60_000), by: sender } },
        { upsert: true }
      )
      return reply(
        card({
          title: 'BOMKES',
          icon: '💥',
          intro: `¡${target.name} fue destruido!`,
          fields: [
            ['Objetivo', target.name, target.emoji],
            ['Botín', money(reward, '+'), '🪙'],
            ['En mano', money(after.coins), '👛'],
            ['Tickets', String(paid.tickets), '🎟️']
          ],
          outro: 'BOOM, BABY'
        })
      )
    }

    await reply(
      card({
        title: 'BOMKES',
        icon: '💨',
        intro: FAIL[Math.floor(Math.random() * FAIL.length)],
        fields: [
          ['Objetivo', target.name, target.emoji],
          ['Tickets', String(paid.tickets), '🎟️']
        ],
        outro: 'LA PRÓXIMA SERÁ MEJOR'
      })
    )
  }
}
