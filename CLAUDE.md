# VolleyScore

Monorepo: `web/` (VolleyScore Studio) y `renderer/` (VolleyScore Renderer, Windows). Responder y documentar en español; código en inglés.

## Una conversación por incidencia

Ante "implementa la #N":

1. `gh issue view N -R rotamosAdmin/marcadorVoleibol`. Si el título dice `[OPUS]` o `[SONNET]` y el modelo en uso es otro, avisar y parar: se cambia con `/model`.
2. Comprobar que las incidencias de las que depende están cerradas.
3. La incidencia indica el cambio de `openspec/changes/` y el grupo de su `tasks.md`; si no tiene grupo, las tareas están en ella. Leer solo ese grupo, las especificaciones enlazadas y las decisiones de `design.md` que afecten.
4. `bash scripts/estado.sh N "In progress"` y rama `feature/N-descripcion` desde `main` actualizado.
5. Implementar y probar solo ese grupo. Marcar una tarea en `tasks.md` únicamente si está verificada.
6. Abrir el PR con `Closes #N` y pasar a `Review`. Fusionar solo si la persona usuaria lo aprueba y CI está en verde.
7. Tras fusionar: pasar a `Done` y, a `Ready`, las incidencias que queden desbloqueadas.

No lanzar subagentes: consumen tokens y cada conversación ya usa el modelo adecuado.

## Recorrido automático

`scripts/recorrer-tablero.sh` hace las incidencias de Ready del tablero VolleyScore, cada una en una sesión `claude -p` con el modelo de su título. En esas sesiones (las que empiezan con «MODO RECORRIDO AUTOMÁTICO»), y solo en ellas:

- No se prueba en local en el navegador. La sesión deja el trabajo en commits y la descripción del PR en `.recorrido/pr-N.md`; el script sube la rama y abre el PR.
- Fusiona el script, sin aprobación, si todas las comprobaciones están en verde.
- Se implementa todo el grupo. Lo que solo se comprueba a mano (el .exe, el móvil, el diseño) queda sin marcar en `tasks.md`, se enumera en el PR y la incidencia queda con la etiqueta `prueba-manual`.
- Un requisito previo que se pueda hacer en el repositorio (archivar un cambio, por ejemplo) se hace primero, en el mismo PR.
- Solo se aparta con la etiqueta `necesita-persona` lo que no se puede hacer sin una persona: una decisión sin tomar, algo externo al repositorio o un secreto.

## Documentación

Todo cambio que altere una pantalla, un diálogo, un aviso o un comportamiento visible actualiza **en el mismo PR**, aunque no venga de una incidencia:

- `docs/documento-funcional.md` y las capturas afectadas de `docs/capturas/` (cómo repetirlas, en `docs/desarrollo.md`).
- `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`, si les afecta.

## Publicar una versión

Solo si la persona usuaria lo pide. Seguir todos los pasos de `renderer/README.md`, «Publicar una versión», incluido el último: dejar el programa publicado en `renderer/dist`, que es donde se prueba en local.

## GitHub

El repositorio es de `rotamosAdmin` (`-R rotamosAdmin/marcadorVoleibol` en las órdenes de `gh`); el token es el de la sesión `oianer` de `gh`, que no suele ser la activa. No cambiar la cuenta global; en cada orden:

    export GH_TOKEN=$(gh auth token --user oianer)
    git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push

Nunca trabajar directamente en `main`.

## Ramas

Como máximo `main` y la rama en curso, en local y en el remoto. Al fusionar un PR se borra su rama: `gh pr merge N --merge --delete-branch`, y después `git checkout main`, `git pull` y `git branch -d` para la local. Comprobar con `git branch` y `git ls-remote --heads origin`.

Excepción: las ramas `dependabot/…` del remoto. Las crea Dependabot con sus PR y se borran solas al fusionarlos o cerrarlos; no se borran a mano ni cuentan para el límite.
