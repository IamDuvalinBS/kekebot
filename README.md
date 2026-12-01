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
   ├─ gacha/     rw, rk, c, harem, kekes, bomkes, yanderandom (owner)
   ├─ perfil/    perfil, setbio, setpfp, cumple, marry, divorce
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

## Gacha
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
cd keke && npm install
nano core/config.js   # PAIRING_NUMBER y OWNERS (opcional: se pregunta al iniciar)
npm start
```
Sale un código en consola → WhatsApp > Dispositivos vinculados > Vincular con número.

## Render
Build: `npm install` · Start: `npm start`
Los datos ya están en core/config.js. Usa un repositorio PRIVADO en GitHub.
En Mongo Atlas: Network Access → 0.0.0.0/0.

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

## Descargas (`src/descargas/`)
Cada archivo trae sus imports, sus funciones y su comando (nada de motores aparte).
| Comando | Variantes | Qué hace |
|---|---|---|
| `.play <nombre/enlace>` | mp3, mp3doc | Audio de YouTube. `.mp3doc` lo manda como documento |
| `.video <nombre/enlace>` | mp4, mp4doc | Video de YouTube (máx. 30 min). `.mp4doc` lo manda como documento |
| `.tiktok <enlace>` | tt | Video o fotos de TikTok sin marca de agua |

Motores de YouTube: Vreden → yt-dlp (opcional, si lo instalas) → youtubei.js. TikTok: tikwm → btch-downloader.
Tras agregar estos comandos corre `npm install` (nuevas dependencias: axios, youtubei.js, @vreden/youtube_scraper, btch-downloader).
