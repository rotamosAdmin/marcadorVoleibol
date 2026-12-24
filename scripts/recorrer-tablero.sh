#!/bin/bash
# Recorre el tablero y hace, una tras otra, las incidencias de Ready: cada una en una sesión nueva de
# Claude Code con el modelo de su título. Si la CI pasa, fusiona. Lo que solo se puede probar a mano
# queda pendiente con la etiqueta `prueba-manual`; si la incidencia no se puede hacer sin una persona
# (una decisión, algo externo), queda con `necesita-persona` y el recorrido sigue con la siguiente.
#
# Uso (desde la raíz del repositorio, en Git Bash):
#   bash scripts/recorrer-tablero.sh [máximo de incidencias, 5 por defecto]
# Registro: .recorrido/registro.tsv, y la salida de cada sesión en .recorrido/.
set -uo pipefail

MAX=${1:-5}
MAX_TURNS=${MAX_TURNS:-150}
# Solo el tablero «VolleyScore» (proyecto 2 de rotamosAdmin) y solo las incidencias de este repositorio.
REPO=rotamosAdmin/marcadorVoleibol
LABEL=necesita-persona
LABEL_PRUEBA=prueba-manual
DIR=.recorrido
REG=$DIR/registro.tsv

export GH_TOKEN=$(gh auth token --user oianer)
git_r() { git -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"; }

cd "$(git rev-parse --show-toplevel)" || exit 1
mkdir -p "$DIR"
[ -f "$REG" ] || printf 'fecha\tincidencia\tmodelo\tresultado\tpr\tcoste_usd\tdetalle\n' >"$REG"
gh label create "$LABEL" -R "$REPO" --color D93F0B \
  --description "El recorrido automático la dejó para una persona" --force >/dev/null
gh label create "$LABEL_PRUEBA" -R "$REPO" --color FBCA04 \
  --description "Fusionada; queda alguna comprobación a mano" --force >/dev/null

log() { echo "[$(date +%H:%M:%S)] $*"; }
registrar() { printf '%s\t#%s\t%s\t%s\t%s\t%s\t%s\n' "$(date '+%F %T')" "$@" >>"$REG"; }

# Campo de la salida JSON de `claude -p`.
campo() { node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const v=j[process.argv[2]];process.stdout.write(v==null?"":String(v))' "$1" "$2" 2>/dev/null; }

# Deja el repositorio en `main`, limpio y al día. Si no puede, para el recorrido.
volver_a_main() {
  if [ -n "$(git status --porcelain)" ]; then
    log "El árbol de trabajo tiene cambios sin guardar: paro el recorrido para no perderlos."
    exit 1
  fi
  git checkout -q main && git_r pull -q --prune || { log "No he podido actualizar main."; exit 1; }
  for b in $(git branch --format='%(refname:short)' | grep -v '^main$'); do
    if [ -n "$(git log --oneline "main..$b" 2>/dev/null)" ]; then
      echo "$(date '+%F %T') $b $(git rev-parse --short "$b")" >>"$DIR/ramas-borradas.txt"
      log "Borro la rama $b sin fusionar; se recupera con: git branch $b $(git rev-parse --short "$b")"
    fi
    git branch -D "$b" >/dev/null 2>&1
  done
}

# Espera si queda poca cuota de GraphQL en GitHub (5000 puntos por hora, compartidos con todo lo que
# use la cuenta). Las consultas del tablero y `gh pr …` gastan de ahí; REST tiene su propia cuota. Se
# pregunta a GraphQL mismo: el recuento de `rate_limit` por REST a veces dice que queda cuota cuando no.
esperar_cuota() {
  local queda reset espera
  queda=$(gh api graphql -f query='{rateLimit{remaining}}' --jq .data.rateLimit.remaining 2>/dev/null)
  if [ -z "$queda" ] || [ "$queda" -lt 300 ]; then
    reset=$(gh api rate_limit --jq .resources.graphql.reset 2>/dev/null || echo 0)
    espera=$(( reset - $(date +%s) + 15 ))
    [ "$espera" -lt 60 ] && espera=60
    log "Queda poca cuota de GitHub. Espero $((espera / 60)) min a que se renueve." >&2
    sleep "$espera"
  fi
}

# Primera incidencia de Ready que no esté apartada para una persona ni vista en esta pasada. Si GitHub
# no responde (cuota agotada, red), lo vuelve a intentar durante una hora antes de rendirse.
siguiente() {
  local hechas=" $1 " lista i
  for i in $(seq 1 12); do
    esperar_cuota
    if lista=$(gh project item-list 2 --owner rotamosAdmin --limit 500 --format json \
      --jq ".items[]|select(.status==\"Ready\" and .content.type==\"Issue\" and .content.repository==\"$REPO\" and ((.labels // [])|index(\"$LABEL\")|not))|.content.number" 2>/dev/null); then
      for n in $lista; do
        case "$hechas" in *" $n "*) continue ;; esac
        echo "$n"; return
      done
      return
    fi
    log "No he podido leer el tablero; lo intento de nuevo en 5 minutos." >&2
    sleep 300
  done
  log "El tablero sigue sin responder: paro el recorrido." >&2
  exit 3
}

# Marca la incidencia para una persona; la sesión ya debería haber comentado el motivo.
para_persona() {
  esperar_cuota
  gh api -X POST "repos/$REPO/issues/$1/labels" -f "labels[]=$LABEL" >/dev/null
  [ -n "${2:-}" ] && gh api "repos/$REPO/issues/$1/comments" -f body="Recorrido automático: $2" >/dev/null
  bash scripts/estado.sh "$1" Ready >/dev/null
}

# Para todo si la sesión se ha quedado sin límite de uso: saltar a la siguiente fallaría igual.
sin_limite() {
  grep -qiE 'usage limit|rate limit|limit reached|out of (credits|usage)|credit balance' "$1"
}

REGLAS=$(cat <<'EOF'
MODO RECORRIDO AUTOMÁTICO. Nadie te está mirando: no puedes preguntar ni esperar respuesta.
Sigue CLAUDE.md para la incidencia, con estas diferencias:
- El objetivo es dejar el desarrollo terminado. Implementa todo el grupo y verifica lo que se pueda
  comprobar con órdenes (tipos, lint, pruebas, build, curl). No hace falta probar en el navegador.
- No subas la rama ni abras el PR: lo hace el script. Deja el trabajo en commits en la rama
  feature/N-descripcion, con el árbol limpio.
- Las tareas que solo se pueden comprobar a mano (el .exe de Windows, un móvil, mirar el diseño, medir
  en Chrome, una cuenta externa) no te paran: hazlas hasta donde se pueda y déjalas sin marcar en
  tasks.md. Enuméralas en la descripción del PR, en un apartado «## Para probar a mano», y comenta
  lo mismo en la incidencia. Termina igualmente.
- Si la incidencia tiene un requisito previo («Antes: …») que se puede hacer en el repositorio (por
  ejemplo, archivar un cambio de OpenSpec), hazlo primero, en la misma rama y el mismo PR. Si ese cambio
  tiene tareas sin verificar, menciónalas en el PR.
- Solo termina con PARA_PERSONA si no se puede seguir sin una persona: una decisión que la incidencia,
  las especificaciones y design.md no toman; un requisito previo que no está en el repositorio; o algo
  sin lo que el código no funciona (un secreto, una cuenta). Antes de escribir código, compruébalo.
- Si eso aparece a mitad, descarta tus cambios y borra la rama.
- Para terminar con PARA_PERSONA: comenta en la incidencia qué hace falta decidir o hacer, en una o dos
  frases; vuelve a `main` con el árbol limpio; y escribe como última línea: RESULTADO: PARA_PERSONA.
- Al terminar, escribe la descripción del PR en .recorrido/pr-N.md (N, el número de la incidencia):
  qué cambia, qué has comprobado y, si hace falta, «## Para probar a mano». El script sube la rama,
  abre el PR con `Closes #N`, lo pasa a Review, espera a la CI y fusiona. Quédate en la rama y escribe
  como última línea: RESULTADO: LISTO, y si dejas algo para probar a mano, la penúltima: PRUEBA_MANUAL.
- No regeneres el .exe ni publiques versiones.
EOF
)

# Sube la rama en la que dejó la sesión el trabajo y abre el PR con la descripción que escribió.
# $1 = incidencia, $2 = título. Escribe el número del PR; nada si no hay nada que subir.
subir_y_abrir_pr() {
  local rama cuerpo f="$DIR/pr-$1.md"
  rama=$(git branch --show-current)
  [ -n "$rama" ] && [ "$rama" != main ] || return 1
  if [ -n "$(git status --porcelain)" ]; then  # mejor guardar de más que perder trabajo
    git add -A && git commit -qm "Recorrido: cambios que la sesión dejó sin guardar (#$1)" >/dev/null
  fi
  [ -n "$(git log --oneline "origin/main..$rama")" ] || return 1
  git_r push -q -u origin "$rama" >/dev/null 2>&1 || return 1
  cuerpo=$( [ -f "$f" ] && cat "$f" || echo "Implementa la incidencia." )
  printf '%s' "$cuerpo" | grep -q "Closes #$1" || cuerpo="Closes #$1"$'\n\n'"$cuerpo"
  cuerpo="$cuerpo"$'\n\n'"🤖 Generated with [Claude Code](https://claude.com/claude-code)"
  gh api "repos/$REPO/pulls" -f title="$2" -f head="$rama" -f base=main -f body="$cuerpo" --jq .number 2>/dev/null
}

# Lanza una sesión. $1 = archivo de salida, $2 = modelo (vacío = el de por defecto), $3 = encargo.
sesion() {
  local args=(-p --output-format json --permission-mode auto --max-turns "$MAX_TURNS"
    --append-system-prompt "$REGLAS")
  [ -n "$2" ] && args+=(--model "$2")
  claude "${args[@]}" "$3" >"$1" 2>&1
}

# Espera a que la CI del PR termine, como mucho una hora. 0 si todo está en verde. Va por REST, que no
# gasta la cuota de GraphQL, y pide dos lecturas seguidas sin nada pendiente, porque algún workflow
# (OpenSpec, el empaquetado) aparece unos segundos más tarde.
esperar_ci() {
  local i sha estados limpias=0
  sleep 30
  for i in $(seq 1 120); do
    sha=$(gh api "repos/$REPO/pulls/$1" --jq .head.sha 2>/dev/null)
    estados=" $(gh api "repos/$REPO/commits/$sha/check-runs?per_page=100" \
      --jq '[.check_runs[]|if .status!="completed" then "pending" else .conclusion end]|join(" ")' 2>/dev/null) "
    case "$estados" in
      "  " | *" pending "*) limpias=0 ;;  # aún sin comprobaciones, sin red o sin terminar
      *" failure "* | *" cancelled "* | *" timed_out "* | *" action_required "* | *" startup_failure "*)
        return 1 ;;
      *) limpias=$((limpias + 1)); [ "$limpias" -ge 2 ] && return 0 ;;
    esac
    sleep 30
  done
  return 1
}

# Fusiona por REST y borra la rama. Lo intenta tres veces, por si GitHub falla un momento.
fusionar() {
  local i rama
  rama=$(gh api "repos/$REPO/pulls/$1" --jq .head.ref 2>/dev/null)
  for i in 1 2 3; do
    if gh api -X PUT "repos/$REPO/pulls/$1/merge" -f merge_method=merge >/dev/null 2>&1; then
      gh api -X DELETE "repos/$REPO/git/refs/heads/$rama" >/dev/null 2>&1
      return 0
    fi
    sleep 60
  done
  return 1
}

volver_a_main
vistas=""
hechas=0
while [ "$hechas" -lt "$MAX" ]; do
  n=$(siguiente "$vistas")
  [ -z "$n" ] && { log "No quedan incidencias en Ready."; break; }
  vistas="$vistas $n"
  hechas=$((hechas + 1))

  titulo=$(gh api "repos/$REPO/issues/$n" --jq .title)
  case "$titulo" in
    *"[OPUS]"*) modelo=opus ;;
    *"[SONNET]"*) modelo=sonnet ;;
    *) modelo="" ;;
  esac
  log "#$n ($([ -n "$modelo" ] && echo "$modelo" || echo "modelo por defecto")): $titulo"

  out="$DIR/$n-$(date +%Y%m%d-%H%M%S).json"
  sesion "$out" "$modelo" "implementa la #$n"
  if sin_limite "$out"; then
    log "Se ha acabado el límite de uso. Paro el recorrido."
    registrar "$n" "$modelo" "sin límite" "" "$(campo "$out" total_cost_usd)" "$out"
    exit 2
  fi
  coste=$(campo "$out" total_cost_usd)
  texto=$(campo "$out" result)
  ultima=$(printf '%s\n' "$texto" | grep -oE 'RESULTADO: (PR [0-9]+|PARA_PERSONA|LISTO)' | tail -1)

  case "$ultima" in
    "RESULTADO: PARA_PERSONA")
      para_persona "$n"
      registrar "$n" "$modelo" "para ti" "" "$coste" "$out"
      log "#$n necesita a una persona: la dejo con la etiqueta $LABEL."
      volver_a_main
      continue
      ;;
    "RESULTADO: PR "*) pr=${ultima#RESULTADO: PR } ;;
    "RESULTADO: LISTO")
      pr=$(subir_y_abrir_pr "$n" "$(printf '%s' "$titulo" | sed -E 's/^\[(OPUS|SONNET)\] *//')")
      if [ -z "$pr" ]; then
        log "#$n: la sesión terminó pero no he podido subir la rama ni abrir el PR. La dejo para ti."
        para_persona "$n" "la sesión terminó, pero el script no pudo subir la rama ni abrir el PR. El commit está en \`$DIR/ramas-borradas.txt\`."
        registrar "$n" "$modelo" "sin PR" "" "$coste" "$out"
        volver_a_main
        continue
      fi
      esperar_cuota
      bash scripts/estado.sh "$n" Review >/dev/null
      ;;
    *)
      log "#$n: la sesión no ha terminado bien ($(campo "$out" subtype)). La dejo para ti."
      git checkout -q . 2>/dev/null; git clean -fdq 2>/dev/null
      for b in $(git branch --format='%(refname:short)' | grep -v '^main$'); do
        git_r push -q origin --delete "$b" 2>/dev/null
      done
      para_persona "$n" "la sesión no terminó (\`$(campo "$out" subtype)\`); no hay PR. Detalles en \`$out\`."
      registrar "$n" "$modelo" "error" "" "$coste" "$out"
      volver_a_main
      continue
      ;;
  esac

  log "#$n: PR #$pr abierto. Espero a la CI."
  if ! esperar_ci "$pr"; then
    log "#$n: la CI ha fallado. Un intento para arreglarla."
    out2="$DIR/$n-ci-$(date +%Y%m%d-%H%M%S).json"
    rama=$(gh api "repos/$REPO/pulls/$pr" --jq .head.ref)
    git_r fetch -q origin "$rama" && git checkout -q "$rama" 2>/dev/null || git checkout -q -b "$rama" "origin/$rama"
    git_r pull -q --ff-only origin "$rama" 2>/dev/null
    sesion "$out2" "$modelo" "La CI del PR #$pr (incidencia #$n, rama $rama) ha fallado. Mira qué falla con \`gh pr checks $pr -R $REPO\` y \`gh run view --log-failed\` y arréglalo con commits en esa rama, que ya está sacada. No la subas: lo hace el script. Si no se puede arreglar sin una decisión, termina con PARA_PERSONA. Al terminar, quédate en la rama con el árbol limpio; última línea: RESULTADO: LISTO."
    sin_limite "$out2" && { log "Se ha acabado el límite de uso. Paro el recorrido."; exit 2; }
    coste="$coste+$(campo "$out2" total_cost_usd)"
    [ "$(git branch --show-current)" = "$rama" ] && git_r push -q origin "$rama" >/dev/null 2>&1
    if ! esperar_ci "$pr"; then
      gh api "repos/$REPO/issues/$pr/comments" -f body="Recorrido automático: la CI sigue fallando tras un intento de arreglo. Se puede restaurar la rama desde este PR." >/dev/null
      gh api -X PATCH "repos/$REPO/pulls/$pr" -f state=closed >/dev/null
      gh api -X DELETE "repos/$REPO/git/refs/heads/$rama" >/dev/null 2>&1
      para_persona "$n" "la CI del PR #$pr falló dos veces; lo he cerrado y se puede restaurar la rama desde él."
      registrar "$n" "$modelo" "CI en rojo" "$pr" "$coste" "$out2"
      log "#$n: la CI sigue en rojo. PR cerrado; la dejo para ti."
      git checkout -q main; volver_a_main
      continue
    fi
  fi

  if fusionar "$pr"; then
    git checkout -q main; volver_a_main
    esperar_cuota
    bash scripts/estado.sh "$n" Done >/dev/null
    resultado=fusionada
    if printf '%s\n' "$texto" | grep -q 'PRUEBA_MANUAL' || grep -qs 'Para probar a mano' "$DIR/pr-$n.md"; then
      gh api -X POST "repos/$REPO/issues/$n/labels" -f "labels[]=$LABEL_PRUEBA" >/dev/null
      resultado="fusionada, prueba manual"
    fi
    log "#$n: PR #$pr fusionado. Muevo a Ready lo que se haya desbloqueado."
    out3="$DIR/$n-desbloquear-$(date +%Y%m%d-%H%M%S).json"
    esperar_cuota
    MAX_TURNS=40 sesion "$out3" sonnet "Se acaba de fusionar la #$n. Haz solo el paso 7 de CLAUDE.md: pasa a Ready con scripts/estado.sh las incidencias que esto desbloquee (las de Backlog cuyas dependencias estén ya todas cerradas). No toques código ni ramas. Última línea: RESULTADO: HECHO."
    registrar "$n" "$modelo" "$resultado" "$pr" "$coste+$(campo "$out3" total_cost_usd)" "$out"
  else
    para_persona "$n" "la CI pasó pero no he podido fusionar el PR #$pr (¿conflictos o una comprobación obligatoria?)."
    registrar "$n" "$modelo" "sin fusionar" "$pr" "$coste" "$out"
    log "#$n: no he podido fusionar el PR #$pr. La dejo para ti."
    git checkout -q main; volver_a_main
  fi
done
log "Fin del recorrido. Resumen en $REG"
