# Tasks

Cada grupo es una incidencia y un PR. El 2 depende del 1. El 3 necesita, además, la incidencia de Rotamos y una versión publicada del programa de Windows con el grupo 2.

## 1. API: recibir, guardar y servir los escudos

- [x] 1.1 `logoUrl` opcional en el contrato (D1); pruebas de dirección mal escrita, demasiado larga y repetición de la creación
- [x] 1.2 `PARTNER_LOGO_URLS` en el adaptador de la plataforma y comprobación del prefijo (D3); pruebas de otro club, `http`, `..`, usuario en la dirección, prefijo mal escrito y sin variable
- [x] 1.3 `logos` en el registro de edición y en el que se importa (D2); pruebas de que sobrevive a envíos y relevo, y de que un partido sin escudos se guarda igual que antes
- [x] 1.4 `GET /api/logo/<código>/<A|B>` (D4); pruebas de tipo por contenido, SVG, tamaño sin `Content-Length`, tiempo agotado, redirección, 404 y límites
- [x] 1.5 Rutas en `api/` y en `npm run dev`
- [x] 1.6 `docs/despliegue.md`: contrato, variable y alta de un club

## 2. Windows: importar con los escudos

- [ ] 2.1 Leer `logos` al importar; pruebas con un registro sin ellos y con uno mal formado
- [ ] 2.2 Descargar y validar los escudos con el tiempo máximo de D5; pruebas de uno solo, fallo y varios sets
- [ ] 2.3 Colores de D7; pruebas con color del club, por defecto, elegido y dos escudos parecidos
- [ ] 2.4 «Importar marcador»: texto de la casilla, solo los que faltan y equipos intercambiados (D6); pruebas desde código y desde ZIP
- [ ] 2.5 Comprobar en el programa que su política de contenido deja descargar los escudos
- [ ] 2.6 `documento-funcional.md`, `guia-de-uso.md` (con la resolución del rival), `problemas-frecuentes.md` y capturas

## 3. Prueba con Rotamos

- [ ] 3.1 Registrar en Vercel el almacenamiento del club de prueba y publicar
- [ ] 3.2 A mano: anotar desde Rotamos un partido contra un rival con escudo e importarlo con el programa publicado
- [ ] 3.3 A mano: lo mismo con un rival sin escudo
