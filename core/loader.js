// Carga todos los plugins de /src. La carpeta donde está el archivo = categoría.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { logger } from './logger.js'

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src')

export const registry = {
  commands: new Map(), // nombre/alias -> plugin
  plugins: [], // plugins únicos con comando
  befores: [], // plugins con hook before()
  groupUpdates: [] // plugins con hook groupUpdate(sock, update): entradas y salidas del grupo
}

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else if (entry.name.endsWith('.js')) yield full
  }
}

export async function loadPlugins() {
  const commands = new Map()
  const plugins = []
  const befores = []
  const groupUpdates = []
  const stamp = Date.now()

  for (const file of walk(SRC)) {
    try {
      const { default: exported } = await import(`${pathToFileURL(file).href}?v=${stamp}`)
      if (!exported) continue
      // Un archivo puede exportar un plugin o un array de plugins (ej. src/nsfw/reacciones.js)
      for (const plugin of Array.isArray(exported) ? exported : [exported]) {
        plugin.category ??= path.basename(path.dirname(file))
        if (typeof plugin.before === 'function') befores.push(plugin)
        if (typeof plugin.groupUpdate === 'function') groupUpdates.push(plugin)
        if (plugin.name) {
          plugins.push(plugin)
          for (const n of [plugin.name, ...(plugin.aliases || [])]) commands.set(n.toLowerCase(), plugin)
        }
      }
    } catch (err) {
      logger.error(err, `Error cargando ${path.relative(SRC, file)}`)
    }
  }

  registry.commands = commands
  registry.plugins = plugins
  registry.befores = befores
  registry.groupUpdates = groupUpdates
  logger.info(`${plugins.length} comandos cargados`)
}

export function watchPlugins() {
  let timer
  try {
    fs.watch(SRC, { recursive: true }, () => {
      clearTimeout(timer)
      timer = setTimeout(loadPlugins, 500)
    })
    logger.info('Recarga en caliente activada')
  } catch {
    logger.warn('Tu Node no soporta fs.watch recursivo; reinicia para ver cambios')
  }
}
