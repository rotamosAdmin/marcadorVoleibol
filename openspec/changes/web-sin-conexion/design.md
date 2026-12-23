# Design

## Context

La web es una sola página con rutas tras `#`, así que basta con servir `index.html` y los ficheros de `assets/` para abrir cualquier pantalla. Los partidos ya se guardan en IndexedDB y se envían al volver la red. La auditoría no pudo confirmar en un móvil real cómo reacciona el navegador al recargar sin red.

## Goals / Non-Goals

**Goals:**
- Abrir la web y continuar un partido guardado sin conexión.
- Que una versión nueva no interrumpa a quien está anotando.

**Non-Goals:**
- Instalar la web como aplicación (manifiesto, icono): se puede añadir después.
- Seguir un partido sin conexión: necesita la nube.
- Usarlo en el `.exe`.

## Decisions

### D1. Confirmar antes

El primer paso es reproducirlo en un móvil Android y en un iPhone: abrir un partido, cortar la red, cerrar el navegador y volver a abrir. Si el navegador ya la abre desde su caché, se documenta y se cierra el cambio sin `service worker`.

### D2. `service worker` mínimo, sin dependencias

Escrito a mano: al instalar, guarda `index.html` y la lista de `assets/` que genera la compilación (un plugin pequeño de Vite escribe la lista en `sw.js`). Las navegaciones van a la red con un tiempo límite de 3 s y, si falla, a la copia guardada; `assets/` sale siempre de la caché. `/api/*` nunca pasa por la caché. *Alternativa descartada*: `vite-plugin-pwa`/Workbox; añade dependencias para algo que cabe en un fichero.

### D3. Versión nueva

El `service worker` nuevo queda en espera; la página muestra «Hay una versión nueva» con «Actualizar», que lo activa y recarga. En la pantalla de anotar, el aviso espera a que se salga de ella.

### D4. Solo en la web

`main.ts` solo lo registra si no está en el `.exe` (la misma comprobación que elige el adaptador de escritorio) y en producción. `vercel.json` sirve `sw.js` con `Cache-Control: no-cache`, y la política de contenido ya permite `'self'`.

## Risks / Trade-offs

- [Una caché vieja deja a alguien en una versión rota] → Las navegaciones van primero a la red; la versión nueva se avisa y se puede activar.
- [Un error en el `service worker` afecta a todas las visitas] → Prueba con Vitest de la lógica de rutas y comprobación manual en la versión de prueba del PR, con la red cortada desde las herramientas del navegador.
