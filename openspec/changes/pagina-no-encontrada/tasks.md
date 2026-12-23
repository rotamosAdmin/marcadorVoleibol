# Tasks

Un grupo, una incidencia y un PR.

Incidencia: #383.

## 1. Página no encontrada

- [ ] 1.1 `web/404.html` con cabecera (logotipo y «Marcador»), título, texto, botón «Ir a la portada», `noindex` y `<meta http-equiv="refresh" content="5; url=/">` (D3, D4); `web/vite.config.ts` con la segunda entrada (D1); verificación: `npm run build` deja `web/dist/404.html`
- [ ] 1.2 `web/public/404.css` con los valores de `tokens.css` en claro y oscuro, sin estilos ni scripts en línea (D2); verificación: se ve igual que la web en los dos temas
- [ ] 1.3 Pruebas: las variables de `404.css` coinciden con las de `tokens.css`; `dist/404.html` solo enlaza rutas absolutas y lleva la redirección a `/` (D5); `npm test` en verde
- [ ] 1.4 Versión de prueba: `vercel curl /no-existe` y `/a/b/c` dan 404 con la página nueva; `/api/live/ABCDEF` sigue dando JSON; en el navegador, a los 5 s se abre la portada
- [ ] 1.5 Documentación: la página en `docs/documento-funcional.md` con su captura en `docs/capturas/`, en claro y oscuro; `docs/despliegue.md` (cómo la sirve Vercel) y `docs/problemas-frecuentes.md` («Página no encontrada»)
- [ ] 1.6 `npm test`, `npm run lint` y `npm run build` en `web/`
