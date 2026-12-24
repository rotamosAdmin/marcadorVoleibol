#!/bin/bash
# Consulta el uso de la base de Upstash (API de gestión) y avisa con una incidencia
# si los comandos del mes o el espacio pasan del umbral del plan Free.
# No usa Redis ni la web publicada: solo la API de gestión (api.upstash.com) y la de GitHub.
#
# Entorno obligatorio: UPSTASH_EMAIL, UPSTASH_API_KEY, UPSTASH_DB_ID, GH_TOKEN, GITHUB_REPOSITORY
# Opcional: UMBRAL (% , 60), LIMITE_COMANDOS (500000), LIMITE_BYTES (250000000),
#           UPSTASH_API_URL (https://api.upstash.com/v2), SOLO_MOSTRAR=1 (no abre incidencia)
set -euo pipefail

faltan=()
for v in UPSTASH_EMAIL UPSTASH_API_KEY UPSTASH_DB_ID; do
  [ -n "${!v:-}" ] || faltan+=("$v")
done
if [ ${#faltan[@]} -gt 0 ]; then
  echo "::error title=Faltan secretos::Crea en Settings > Secrets and variables > Actions: ${faltan[*]} (ver docs/desarrollo.md, «Aviso de uso de Upstash»)."
  exit 1
fi

UMBRAL=${UMBRAL:-60}
LIMITE_COMANDOS=${LIMITE_COMANDOS:-500000}
LIMITE_BYTES=${LIMITE_BYTES:-250000000}
API=${UPSTASH_API_URL:-https://api.upstash.com/v2}
TITULO="Aviso: el uso de Upstash se acerca al límite del plan Free"

# Las credenciales van por -K (stdin), no en la línea de órdenes.
resp=$(printf 'user = "%s:%s"\n' "$UPSTASH_EMAIL" "$UPSTASH_API_KEY" |
  curl -sS -K - --fail-with-body "$API/redis/stats/$UPSTASH_DB_ID?period=1h") || {
  echo "::error title=Upstash::No se pudo leer las estadísticas (¿clave, correo o id de la base incorrectos?)."
  exit 1
}

comandos=$(jq -er '.total_monthly_requests' <<<"$resp") || { echo "::error title=Upstash::La respuesta no trae total_monthly_requests."; exit 1; }
bytes=$(jq -er '.current_storage' <<<"$resp") || { echo "::error title=Upstash::La respuesta no trae current_storage."; exit 1; }

pct_c=$(awk -v a="$comandos" -v b="$LIMITE_COMANDOS" 'BEGIN{printf "%.1f", a*100/b}')
pct_e=$(awk -v a="$bytes" -v b="$LIMITE_BYTES" 'BEGIN{printf "%.1f", a*100/b}')
mb=$(awk -v a="$bytes" 'BEGIN{printf "%.1f", a/1000000}')
limite_mb=$(awk -v a="$LIMITE_BYTES" 'BEGIN{printf "%.0f", a/1000000}')

echo "Comandos del mes: $comandos de $LIMITE_COMANDOS ($pct_c %)"
echo "Espacio: $mb MB de $limite_mb MB ($pct_e %)"
echo "Umbral: $UMBRAL %"

pasa=$(awk -v c="$pct_c" -v e="$pct_e" -v u="$UMBRAL" 'BEGIN{print (c>=u || e>=u) ? 1 : 0}')
if [ "$pasa" != 1 ]; then
  echo "Por debajo del umbral: no hace falta avisar."
  exit 0
fi

cuerpo="Uso de la base de Upstash el $(date -u +%F) (umbral: $UMBRAL %):

- Comandos del mes: **$comandos** de $LIMITE_COMANDOS ($pct_c %)
- Espacio ocupado: **$mb MB** de $limite_mb MB ($pct_e %)

Si se agota el plan Free, el marcador en directo deja de funcionar (503) o no se pueden crear ni enviar partidos hasta el mes siguiente. Conviene revisar el uso en el panel de Upstash o cambiar de plan.

Generado por el flujo «Aviso de uso de Upstash»."

if [ "${SOLO_MOSTRAR:-}" = 1 ]; then
  echo "SOLO_MOSTRAR=1: no se abre incidencia."
  echo "$cuerpo"
  exit 0
fi

abierta=$(gh issue list -R "$GITHUB_REPOSITORY" --state open --limit 100 --json number,title \
  --jq "[.[]|select(.title==\"$TITULO\")][0].number // empty")
if [ -n "$abierta" ]; then
  gh issue comment "$abierta" -R "$GITHUB_REPOSITORY" --body "$cuerpo" >/dev/null
  echo "Comentado en la incidencia #$abierta."
else
  gh issue create -R "$GITHUB_REPOSITORY" --title "$TITULO" --body "$cuerpo"
fi
