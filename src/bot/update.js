import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { config } from '../../core/config.js'
import { logger } from '../../core/logger.js'
import { currentSock } from '../../core/connection.js'
import { vaciarSesionesSubs } from '../../core/subbots.js'

const exec = promisify(execFile)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const IS_RENDER = process.env.RENDER === 'true' || !!process.env.RENDER_SERVICE_ID
const RESTART_EXIT = 2 // start-termux.sh solo se detiene con 0, 1 o 3; Render reinicia con cualquiera

const run = async (cmd, args, timeout = 120_000) => {
  const { stdout, stderr } = await exec(cmd, args, { cwd: ROOT, timeout, maxBuffer: 5 * 1024 * 1024 })
  return `${stdout}${stderr}`.trim()
}

const short = s => String(s).trim().split('\n').slice(-6).join('\n').slice(0, 600)

// Cierra WhatsApp y Mongo con calma y sale con código 2 para que el supervisor lo vuelva a iniciar
async function restart() {
  setTimeout(() => process.exit(RESTART_EXIT), 6000).unref() // tope por si algo se cuelga
  await new Promise(r => setTimeout(r, 1500)) // deja salir el último mensaje
  await vaciarSesionesSubs()
  try { currentSock?.end?.(undefined) } catch {}
  await mongoose.disconnect().catch(() => {})
  process.exit(RESTART_EXIT)
}

async function updateRender(reply) {
  if (!config.deployHook) {
    return reply(
      '⚠️ Para actualizar en Render falta la *Deploy Hook*.\n\n' +
        '1. Render → tu servicio → *Settings* → *Deploy Hook* → copia la URL\n' +
        '2. Pégala en `core/config.js` en `DEPLOY_HOOK`\n\n' +
        'Mientras tanto, cada commit nuevo en GitHub ya se despliega solo (autoDeploy).'
    )
  }
  const res = await fetch(config.deployHook, { method: 'POST', signal: AbortSignal.timeout(15_000) })
  if (!res.ok) return reply(`❌ Render rechazó la orden (HTTP ${res.status}). Revisa la URL de DEPLOY_HOOK.`)
  await reply(
    '🚀 *Actualización pedida a Render.*\n' +
      'Va a bajar lo último de GitHub, instalar y reiniciar. Tarda 2-5 min y el bot se apagará un rato.'
  )
}

async function updateGit(reply) {
  if (!fs.existsSync(path.join(ROOT, '.git'))) {
    return reply('⚠️ Esta carpeta no es un repositorio git, no puedo bajar cambios. Usa `git clone` para instalar el bot.')
  }
  await reply('🔄 Buscando actualizaciones...')
  const before = await run('git', ['rev-parse', 'HEAD'])
  try {
    await run('git', ['pull', '--ff-only'])
  } catch (err) {
    // Típico: cambiaste archivos (ej. config.js) que también cambiaron en el repo. No se fuerza nada.
    return reply(
      '❌ No pude actualizar:\n```' + short(err.stderr || err.message) + '```\n' +
        'Si editaste archivos a mano, guárdalos con `git stash` y vuelve a intentar.'
    )
  }
  const after = await run('git', ['rev-parse', 'HEAD'])
  if (before === after) return reply('✅ Ya tienes la última versión. No hace falta reiniciar.')

  const changed = (await run('git', ['diff', '--name-only', before, after])).split('\n').filter(Boolean)
  let extra = ''
  if (changed.some(f => f === 'package.json' || f === 'package-lock.json')) {
    await reply('📦 Cambiaron las dependencias, instalando...')
    try {
      await run('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], 280_000)
      extra = '\n📦 Dependencias instaladas.'
    } catch (err) {
      return reply('❌ Falló npm install:\n```' + short(err.stderr || err.message) + '```\nNo reinicié el bot para no dejarlo roto.')
    }
  }
  await reply(`✅ Actualizado: ${before.slice(0, 7)} → ${after.slice(0, 7)} (${changed.length} archivos)${extra}\n♻️ Reiniciando...`)
  await restart()
}

const update = {
  name: 'update',
  aliases: ['actualizar', 'upgrade'],
  description: 'Actualiza el bot desde GitHub y lo reinicia (solo dueños)',
  dueno: true,
  async run({ reply }) {
    try {
      if (IS_RENDER) await updateRender(reply)
      else await updateGit(reply)
    } catch (err) {
      logger.error(err, 'update')
      await reply(`❌ Error al actualizar: ${short(err.message)}`)
    }
  }
}

const reiniciar = {
  name: 'restart',
  aliases: ['reiniciar', 'reboot'],
  description: 'Reinicia el bot sin actualizar (solo dueños)',
  dueno: true,
  async run({ reply }) {
    await reply('♻️ Reiniciando el bot...')
    await restart()
  }
}

export default [update, reiniciar]
