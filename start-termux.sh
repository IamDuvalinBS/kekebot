#!/data/data/com.termux/files/usr/bin/env bash
# Arranque para Termux: mantiene el CPU despierto y reinicia el bot si se cae.
# Uso:  bash start-termux.sh      (o: npm run termux)
cd "$(dirname "$0")"

# Evita que Android congele Termux con la pantalla apagada
command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock

# Límite de memoria de Node (ajusta según tu teléfono)
export NODE_OPTIONS="--max-old-space-size=${MAX_RAM_MB:-384}"

[ -d node_modules ] || npm install --omit=dev --no-audit --no-fund

while true; do
  node index.js
  code=$?
  # 0 = apagado manual, 3 = la sesión se abrió en otro lado, 1 = falta configuración
  if [ "$code" -eq 0 ] || [ "$code" -eq 3 ] || [ "$code" -eq 1 ]; then
    echo "Bot detenido (código $code)."
    break
  fi
  echo "Se cayó (código $code). Reiniciando en 5 s... (Ctrl+C para salir)"
  sleep 5
done
