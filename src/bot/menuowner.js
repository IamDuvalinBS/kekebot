import { registry } from '../../core/loader.js'
import { config } from '../../core/config.js'
import { t, LINE } from '../../core/style.js'

export default {
  name: 'menuowner',
  aliases: ['owner', 'ownermenu'],
  description: 'Menú de comandos de owner',
  owner: true,
  async run({ reply, isDueno }) {
    const lista = flag => registry.plugins
      .filter(c => c[flag])
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(c => `➜ ${t(config.prefix + c.name)} - ${c.description || 'Sin descripción'}`)

    const out = [t('MENU OWNER') + ' 👑', '', LINE, t('OWNER'), ...lista('owner')]
    if (isDueno) out.push('', LINE, t('DUEÑO'), ...lista('dueno'))
    out.push('', LINE, t(config.botName.toUpperCase()) + ' 💚')
    await reply(out.join('\n'))
  }
}
