# Keke Bot (Node + Baileys de Fer + MongoDB)

```
keke/
├─ index.js          → arranque
├─ core/             → cerebro (casi no se toca)
│  ├─ handler.js     → prefijo, bot on/off, permisos, before()
│  ├─ loader.js      → carga plugins de /src (carpeta = categoría)
│  ├─ connection.js  → Baileys + reconexión + re-kick de baneados
│  ├─ database.js    → modelos + getUser/getChat (usuarios, grupos, warns, pfp...)
│  ├─ utils.js       → helpers (targets, grupos, fechas, montos)
│  ├─ economy.js     → tienda, bufos, cooldowns y reglas del casino
│  ├─ gacha.js       → apariciones, cooldown de .rw/.rk y tickets
│  └─ style.js       → estilo de TODOS los mensajes
└─ src/              → solo comandos
   ├─ bot/       ping, menu
   ├─ economia/  daily, semanal, navidad, work, crime, mine, afk, bal, baltop, dep, retirar, rob, eshop
   ├─ casino/    penal, bj, coinflip
   ├─ gacha/     rw, rk, c, harem, kekes, bomkes, yandere + yanderandom (owner)
   ├─ perfil/    perfil, setbio, setpfp, cumple, marry, divorce
   ├─ ia/        ia (conversación con Gemini + comando .ia on/off)
   └─ admin/     keke, kick/ban, unban, mute, unmute, close, open, warn, unwarn, warns
```

## Comandos nuevos (y sus variantes)
| Comando | Variantes | Qué hace |
|---|---|---|
| `.afk <motivo>` | ausente, away, brb | 5 Kekecoins por minuto AFK (máx. 24 h por vez). Se paga al escribir cualquier cosa |
| `.kekes` | tickets, ticket | Ver tus tickets 🎟️. Salen solos (1%) al usar `.rw` o `.rk`: el aviso aparece en el mismo mensaje del personaje |
| `.bomkes [n/nombre]` | bomb, kekebom, bombardear | Sin nada: lista planetas y Kekes disponibles. Con número/nombre: bombardea (1 ticket) |
| `.coinflip <cara/cruz> <monto>` | cf, flip, moneda, cara, cruz | Apuesta a la moneda (48%, paga x2). Máx. 30k |
| `.dep <monto/all>` | d, deposit, depositar | Mano → banco |
| `.retirar <monto/all>` | with, withdraw, sacar | Banco → mano |
| `.rob @user` | robar, steal, atracar | Roba solo dinero **en mano** (el banco está a salvo) |
| `.bal [@user]` | balance, cartera, saldo | Usuario, mano, banco y total |
| `.marry @user` | casar, matrimonio | Requiere Keke Anillo 💍 (`.eshop comprar keke`). La otra persona escribe `AceptarKeke` (sin prefijo) o `RechazarKeke` |
| `.divorce` | divorcio, divorciarse | Terminar el matrimonio |
| `.perfil [@user]` | profile, pf, yo | Perfil con foto/gif/video |
| `.setbio <texto>` | bio | Bio (120 caracteres) |
| `.cumple DD/MM` | birthday, setcumple | Cumpleaños |
| `.setpfp` | pfp, setfoto, setgif | Foto/gif/video (≤15 s, ≤8 MB) en el pie del archivo o respondiéndolo. `.setpfp borrar` |

**Admins:** `.keke on/off`, `.kick`/`.ban`, `.unban`, `.mute`/`.unmute`, `.close`, `.open`, `.warn`/`.unwarn`/`.warns` (3 warns = expulsión). El bot debe ser admin para expulsar, silenciar y abrir/cerrar.

## IA conversacional 🧠 (`src/ia/a.js`, un solo archivo)
Keke conversa con Gemini y conoce todos sus comandos (el prompt se arma solo desde los plugins cargados).
- **Activar:** pon `GEMINI_API_KEY` (clave de Google AI Studio) en las variables de entorno o en `core/config.js`. Sin clave, la IA queda apagada. `GEMINI_MODEL` es opcional (si no, elige un flash solo).
- **Cuándo responde:** por privado a cualquier mensaje sin comando; en grupos cuando dicen "keke" (no "kekes"), la mencionan, o responden a un mensaje suyo de IA. Los audios se transcriben solo si le hablan a ella (máx. 90 s).
- **Datos reales:** sabe cuánto tiene el usuario (mano, banco, tickets, anillos) y puede resumir el chat (memoria de 7 h en RAM). No ejecuta comandos ni da dinero: indica qué comando usar.
- **Moderación:** insultos o contenido sexual = advertencia; a las 3 se le bloquea la IA a esa persona (el resto del bot sigue). El owner la perdona con `.ia perdonar @user`.
- **Admins:** `.ia on` / `.ia off` (por grupo) y `.ia reset` (olvida el chat). Sin stickers.

## Gacha
`.yandere <link de Danbooru> [máx. posts]` (owner) agrega los personajes de un post, búsqueda, pool o serie, con galería de fotos. `.yanderandom [n]` (owner) elige `n` animes al azar (def. 6, máx. 10) y agrega todos sus personajes; `.yanderandom <serie>` una serie concreta. Solo rating `g` por defecto (`KEKE_DANBOORU_RATINGS`); ajustes opcionales `KEKE_YANDERE_*` en `core/danbooru.js`.

`.rw` y `.rk` tienen cooldown de **20 min** por usuario (cada uno el suyo). Cada tirada tiene 1% de dar un ticket 🎟️ (`TICKET_CHANCE` en `core/gacha.js`).

## Casino (`core/economy.js` → `CASINO`)
Apuesta máxima **30,000**. Si ganas, se duplica (30k → 60k). Si pierdes, pierdes el 85% y te queda el 15% (30k → te devuelven 4.5k).

## Economía (ajustada)
| | Antes | Ahora |
|---|---|---|
| work (10 min) | 8k–20k | 400–1,800 según el trabajo |
| crime (15 min) | +15k–40k | +1.2k–4.8k según el crimen |
| mine (20 min) | 3k–50k | 0.8k–14k según el mineral |
| daily | 30k → 100k | 10k → 25k |
| semanal | 250k | **60k** |
| navidad | 1M | 250k |

Los trabajos y crímenes son listas `[frase, mínimo, máximo]` al inicio de `work.js` y `crime.js`: agrega los que quieras.

## Termux
```bash
pkg update && pkg upgrade -y
pkg install nodejs-lts git -y
pkg install ffmpeg -y        # opcional: descargas de video
cd kekebot-main && npm install
cp .env.example .env && nano .env   # MONGO_URI, PAIRING_NUMBER, OWNERS, GEMINI_API_KEY
npm run termux               # = bash start-termux.sh (wake-lock + reinicio automático)
```
Sale un código en consola → WhatsApp > Dispositivos vinculados > Vincular con número.
`MAX_RAM_MB=256 npm run termux` baja el tope de memoria de Node si tu teléfono va justo.

## Render
Build: `npm install --omit=dev` · Start: `node index.js` · Health check: `/health` (ya está en `render.yaml`).
Variables: `MONGO_URI`, `PAIRING_NUMBER`, `OWNERS`, `GEMINI_API_KEY` (las demás ya vienen en el yaml).
En Mongo Atlas: Network Access → 0.0.0.0/0. El plan gratis se duerme a los 15 min; el bot se hace ping solo cada 10 min usando `RENDER_EXTERNAL_URL`.
⚠️ No corras Termux y Render a la vez con la misma sesión: WhatsApp expulsa a una (error 440) y esa instancia se apaga sola.
Las claves pueden ir en `core/config.js` (repo PRIVADO) o en `.env` / variables de Render, que tienen prioridad.

## Cambios recientes
- `.ping` mide la latencia real (ida y vuelta con WhatsApp + MongoDB), uptime y RAM.
- La IA ahora responde en el chat cuando falla (key inválida, cuota, timeout, modelo caído…); el owner además ve el detalle técnico. Se corrigió que los modelos 2.5 devolvían respuesta vacía por gastar los tokens "pensando".
- Sesión de WhatsApp en Mongo con caché + escritura en bloque; menos RAM y menos datos (sin sincronizar historial).
- Cierre limpio con SIGTERM/SIGINT y detección de sesión duplicada.

## Crear un comando
`src/<categoria>/<nombre>.js`
```js
import { card } from '../../core/style.js'

export default {
  name: 'hola',
  aliases: ['hi', 'saludo'],   // todos los comandos deben tener variantes
  description: 'Saluda',
  // flags opcionales: owner, group, private, admin, botAdmin, hidden
  async run({ reply, user, args, sock, msg, from }) {
    await reply(card({ title: 'HOLA', intro: '¡Hola!', outro: 'QUÉ GUSTO VERTE' }))
  }
}
```
La carpeta define la categoría del menú; el menú se arma solo.
Hook sin comando: añade `before(ctx)` (devuelve true para cortar). `ctx.cmd` es el comando detectado (si lo hay).

## Prefijos
En `core/config.js` → `PREFIXES` (por defecto `. ! # / $`).

## Menú con foto y botones
- Foto: `photo/menu.jpg`. Botones: `LINKS` en `core/config.js`.
- Baileys se importa solo desde `core/baileys.js`.
