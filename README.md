# Keke Bot (Node + Baileys de Fer + MongoDB)

```
keke/
├─ index.js          → arranque
├─ core/             → cerebro (casi no se toca)
│  ├─ handler.js     → prefijo, flags, permisos, before()
│  ├─ loader.js      → carga plugins de /src (carpeta = categoría)
│  ├─ connection.js  → Baileys + reconexión
│  ├─ mongoAuth.js   → sesión de WhatsApp en Mongo
│  ├─ database.js    → modelo de usuarios
│  ├─ economy.js     → tienda, bufos, cooldowns
│  └─ style.js       → estilo de TODOS los mensajes
└─ src/              → solo comandos
   ├─ bot/       ping.js, menu.js
   ├─ economia/  daily, semanal, navidad, work, crime, mine, bal, baltop, eshop
   ├─ casino/    penal, bj
   ├─ random/    rk, c
   └─ gacha/     rw, harem, yanderandom (owner)
```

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
  aliases: ['hi'],
  description: 'Saluda',
  // flags opcionales: owner, group, private, admin, botAdmin, hidden
  async run({ reply, user, args, sock, msg, from }) {
    await reply(card({ title: 'HOLA', intro: '¡Hola!', outro: 'QUÉ GUSTO VERTE' }))
  }
}
```
La carpeta define la categoría del menú; el menú se arma solo.
Hook sin comando: añade `before(ctx)` (devuelve true para cortar).

## Prefijos
En `core/config.js` → `PREFIXES` (por defecto `. ! # / $`). Agrega o quita los que quieras.

## Menú con foto y botones
- Foto: `photo/menu.jpg` (cámbiala por otra cuando quieras).
- Botones: `LINKS` en `core/config.js` (canal, comunidad, grupo, página). Los vacíos no aparecen.
- Si falla el desplegable, el bot manda la tarjeta con foto (estilo kiss) y, como último recurso, texto.
- Baileys se importa solo desde `core/baileys.js`.
