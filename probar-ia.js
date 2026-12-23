// Uso: node probar-ia.js  (prueba las claves de IA sin encender el bot)
import { config } from './core/config.js'

async function probar(nombre, clave, url, headers) {
  if (!clave) return console.log(`${nombre}: sin clave`)
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
    console.log(`${nombre} (termina en ${clave.slice(-4)}): ${r.ok ? 'FUNCIONA ✅' : `FALLA ❌ ${r.status} ${(await r.text()).slice(0, 200)}`}`)
  } catch (e) {
    console.log(`${nombre}: sin conexión (${e.message})`)
  }
}

await probar('Groq', config.groqKey, 'https://api.groq.com/openai/v1/models', { Authorization: `Bearer ${config.groqKey}` })
await probar('Gemini', config.geminiKey, 'https://generativelanguage.googleapis.com/v1beta/models', { 'x-goog-api-key': config.geminiKey })
