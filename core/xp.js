// Sistema de XP y niveles. Nivel 1 -> 2 pide 100 XP, 2 -> 3 pide 200, y así.
import { User } from './database.js'
import { card } from './style.js'
import { tag } from './utils.js'
import { logger } from './logger.js'

export const XP_COMANDO = 5
const ESPERA_COMANDO_MS = 20_000 // para que no se farmee repitiendo comandos

export const nivelDe = (xp = 0) => Math.floor((Math.sqrt(1 + (4 * xp) / 50) - 1) / 2) + 1
export const xpDeNivel = nivel => 50 * (nivel - 1) * nivel // XP total para llegar a ese nivel

/** Suma XP y avisa en el chat si subió de nivel. Nunca rompe el comando si falla. */
export async function darXp({ sender, reply }, cantidad) {
  try {
    const u = await User.findOneAndUpdate({ jid: sender }, { $inc: { xp: cantidad } }, { new: true })
    if (!u) return
    const nivel = nivelDe(u.xp)
    if (nivel <= nivelDe(u.xp - cantidad)) return
    await reply(
      card({
        title: 'NIVEL UP',
        icon: '🎉',
        intro: `¡${tag(sender)} subiste de nivel!`,
        fields: [['Nivel', String(nivel), '⭐'], ['XP total', String(u.xp), '✨'], ['Siguiente nivel', `${xpDeNivel(nivel + 1) - u.xp} XP`, '🎯']],
        outro: 'SIGUE ASÍ'
      }),
      { mentions: [sender] }
    )
  } catch (err) {
    logger.warn(`xp: ${err.message}`)
  }
}

const ultimo = new Map()
export async function xpPorComando(ctx) {
  if (Date.now() - (ultimo.get(ctx.sender) || 0) < ESPERA_COMANDO_MS) return
  ultimo.set(ctx.sender, Date.now())
  if (ultimo.size > 5000) ultimo.delete(ultimo.keys().next().value)
  await darXp(ctx, XP_COMANDO)
}
