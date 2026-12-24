#!/bin/bash
# Recorre el tablero y hace, una tras otra, las incidencias de Ready: cada una en una sesión nueva de
# Claude Code con el modelo de su título. Si la CI pasa, fusiona; si algo necesita a una persona, la
# deja con la etiqueta `necesita-persona` y sigue con la siguiente.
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
DIR=.recorrido
REG=$DIR/registro.tsv

export GH_TOKEN=$(gh auth token --user oianer)
git_r() { git -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"; }

cd "$(git rev-parse --show-toplevel)" || exit 1
mkdir -p "$DIR"
[ -f "$REG" ] || printf 'fecha\tincidencia\tmodelo\tresultado\tpr\tcoste_usd\tdetalle\n' >"$REG"
gh label create "$LABEL" -R "$REPO" --color D93F0B \
  --description "El recorrido automático la dejó para una persona" --force >/dev/null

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
    git branch -D "$b" >/dev/null 2>&1
  done
}

# Primera incidencia de Ready que no esté apartada para una persona ni vista en esta pasada.
siguiente() {
  local hechas=" $1 "
  gh project item-list 2 --owner rotamosAdmin --limit 500 --format json \
    --jq ".items[]|select(.status==\"Ready\" and .content.type==\"Issue\" and .content.repository==\"$REPO\" and ((.labels // [])|index(\"$LABEL\")|not))|.content.number" |
    while read -r n; do
      case "$hechas" in *" $n "*) continue ;; esac
      echo "$n"; break
    done
}

# Marca la incidencia para una persona; la sesión ya debería haber comentado el motivo.
para_persona() {
  gh issue edit "$1" -R "$REPO" --add-label "$LABEL" >/dev/null
  [ -n "${2:-}" ] && gh issue comment "$1" -R "$REPO" --body "Recorrido automático: $2" >/dev/null
  bash scripts/estado.sh "$1" Ready >/dev/null
}

# Para todo si la sesión se ha quedado sin límite de uso: saltar a la siguiente fallaría igual.
sin_limite() {
  grep -qiE 'usage limit|rate limit|limit reached|out of (credits|usage)|credit balance' "$1"
}

REGLAS=$(cat <<'EOF'
MODO RECORRIDO AUTOMÁTICO. Nadie te está mirando: no puedes preguntar ni esperar respuesta.
Sigue CLAUDE.md para la incidencia, con estas diferencias:
- Antes de escribir código, lee la incidencia, su grupo de tasks.md, las especificaciones y design.md.
  Si algo pide una decisión que no está tomada, si hay un requisito previo («Antes: …») sin hacer, o si
  alguna tarea solo se puede comprobar a mano (el .exe de Windows, un móvil, mirar el diseño, una
  cuenta externa), no empieces: termina con PARA_PERSONA.
- Si eso aparece a mitad, descarta tus cambios, borra la rama local y la remota si la subiste, y
  termina con PARA_PERSONA.
- Para terminar con PARA_PERSONA: comenta en la incidencia qué hace falta decidir o probar, en una o dos
  frases; vuelve a `main` con el árbol limpio; y escribe como última línea: RESULTADO: PARA_PERSONA.
- No hace falta probar en local en el navegador: basta con lo que se pueda comprobar con órdenes
  (tipos, lint, pruebas, build). Puedes subir sin pedir permiso.
- Cuando el PR esté abierto y la incidencia en Review, termina. No esperes a la CI ni fusiones: lo hace
  el script. Última línea: RESULTADO: PR <número del PR>.
- No regeneres el .exe ni publiques versiones.
EOF
)

# Lanza una sesión. $1 = archivo de salida, $2 = modelo (vacío = el de por defecto), $3 = encargo.
sesion() {
  local args=(-p --output-format json --permission-mode auto --max-turns "$MAX_TURNS"
    --append-system-prompt "$REGLAS")
  [ -n "$2" ] && args+=(--model "$2")
  claude "${args[@]}" "$3" >"$1" 2>&1
}

# Espera a que la CI del PR termine, como mucho una hora. 0 si todo está en verde. Consulta el estado
# cada 30 s en vez de usar `--watch`, que devuelve error si se corta la red aunque nada haya fallado.
esperar_ci() {
  local i estados
  sleep 20
  for i in $(seq 1 120); do
    estados=" $(gh pr checks "$1" -R "$REPO" --json bucket --jq '[.[].bucket]|join(" ")' 2>/dev/null) "
    case "$estados" in
      "  " | *" pending "*) sleep 30 ;;  # aún sin comprobaciones, sin red o sin terminar
      *" fail "* | *" cancel "*) return 1 ;;
      *) return 0 ;;
    esac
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

  titulo=$(gh issue view "$n" -R "$REPO" --json title --jq .title)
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
  ultima=$(printf '%s\n' "$texto" | grep -oE 'RESULTADO: (PR [0-9]+|PARA_PERSONA)' | tail -1)

  case "$ultima" in
    "RESULTADO: PARA_PERSONA")
      para_persona "$n"
      registrar "$n" "$modelo" "para ti" "" "$coste" "$out"
      log "#$n necesita a una persona: la dejo con la etiqueta $LABEL."
      volver_a_main
      continue
      ;;
    "RESULTADO: PR "*) pr=${ultima#RESULTADO: PR } ;;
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
    rama=$(gh pr view "$pr" -R "$REPO" --json headRefName --jq .headRefName)
    sesion "$out2" "$modelo" "La CI del PR #$pr (incidencia #$n, rama $rama) ha fallado. Mira qué falla con \`gh pr checks $pr -R $REPO\` y \`gh run view --log-failed\`, arréglalo en esa rama y súbelo. Si no se puede arreglar sin una decisión, termina con PARA_PERSONA. Al terminar, última línea: RESULTADO: PR $pr."
    sin_limite "$out2" && { log "Se ha acabado el límite de uso. Paro el recorrido."; exit 2; }
    coste="$coste+$(campo "$out2" total_cost_usd)"
    if ! esperar_ci "$pr"; then
      gh pr close "$pr" -R "$REPO" --delete-branch \
        --comment "Recorrido automático: la CI sigue fallando tras un intento de arreglo. Se puede restaurar la rama desde este PR." >/dev/null
      para_persona "$n" "la CI del PR #$pr falló dos veces; lo he cerrado y se puede restaurar la rama desde él."
      registrar "$n" "$modelo" "CI en rojo" "$pr" "$coste" "$out2"
      log "#$n: la CI sigue en rojo. PR cerrado; la dejo para ti."
      git checkout -q main; volver_a_main
      continue
    fi
  fi

  if gh pr merge "$pr" -R "$REPO" --merge --delete-branch >/dev/null 2>&1; then
    git checkout -q main; volver_a_main
    bash scripts/estado.sh "$n" Done >/dev/null
    log "#$n: PR #$pr fusionado. Muevo a Ready lo que se haya desbloqueado."
    out3="$DIR/$n-desbloquear-$(date +%Y%m%d-%H%M%S).json"
    MAX_TURNS=40 sesion "$out3" sonnet "Se acaba de fusionar la #$n. Haz solo el paso 7 de CLAUDE.md: pasa a Ready con scripts/estado.sh las incidencias que esto desbloquee (las de Backlog cuyas dependencias estén ya todas cerradas). No toques código ni ramas. Última línea: RESULTADO: HECHO."
    registrar "$n" "$modelo" "fusionada" "$pr" "$coste+$(campo "$out3" total_cost_usd)" "$out"
  else
    para_persona "$n" "la CI pasó pero no he podido fusionar el PR #$pr (¿conflictos?)."
    registrar "$n" "$modelo" "sin fusionar" "$pr" "$coste" "$out"
    log "#$n: no he podido fusionar el PR #$pr. La dejo para ti."
    git checkout -q main; volver_a_main
  fi
done
log "Fin del recorrido. Resumen en $REG"
