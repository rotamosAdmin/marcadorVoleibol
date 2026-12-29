# Incidencia para Rotamos

Borrador para `rotamosAdmin/voleibol-app`, con la plantilla de ese repositorio. Etiquetas: `feature` y `SONNET`. Va en la épica #1107, después de la #1109.

## [Feature] Marcador en directo: enviar los escudos de los equipos

**Prioridad:** Media

### Objetivo
Al pulsar «Anotar», enviar al marcador la dirección del escudo de cada equipo, si existe, para que el partido se importe en el programa de vídeo con los escudos puestos.

| Equipo | Escudo que se envía |
|---|---|
| Propio (los dos, en un derbi) | El de Ajustes › Identidad (`clubes.escudo_url`) |
| Rival de federación o de liga | El guardado en `escudos_clubes`, por `rival_club_id_externo` y el proveedor de la competición |
| Rival escrito a mano, o de un organizador sin escudos | Ninguno |

- Va en `teams.A.logoUrl` y `teams.B.logoUrl` de `POST /api/partner/matches`. Si no hay escudo, se omite.
- Solo direcciones públicas del almacenamiento de la instalación. El escudo inicial (`/escudo.png`, de `public/`) no se envía.
- **Solo los ya guardados:** no se descarga ninguno de la federación en ese momento, para no retrasar «Anotar». La sincronización de la competición ya los guarda.
- Los escudos se siguen gestionando donde siempre: no hay pantallas ni ajustes nuevos.

Fuera de alcance: guardar los escudos de los rivales a más de 128 px y añadir escudo a un rival escrito a mano.

### Archivos afectados
- `lib/marcador/partido.ts` y `lib/marcador/cliente.ts`
- `docs/INSTALACION_CLUB.md`: qué dirección hay que registrar en el marcador al dar de alta un club
- `docs/ARCHITECTURE.md`, `docs/CURRENT_STATE.md`
- `compliance/05-proveedores-subencargados.md`: se añade la dirección del escudo a lo que se envía

### Impacto
Quien edita el vídeo no tiene que buscar los escudos.

### Riesgos
- Si el almacenamiento del club no está registrado en el marcador, el partido se crea sin escudos y sin error: se comprueba al dar de alta el club.

### Criterios de aceptación
- [ ] En un partido de federación, en casa y fuera, se envían los dos escudos, cada uno en su equipo.
- [ ] En un partido de una liga propia, se envía el del club rival si lo tiene.
- [ ] En un derbi, los dos equipos llevan el del club.
- [ ] Con un rival escrito a mano se envía solo el propio, y con el escudo inicial de la instalación, ninguno.
- [ ] Si el rival aún no tiene escudo guardado, «Anotar» funciona igual y sin esperar.
- [ ] Al cambiar el escudo en Ajustes, el siguiente partido que se empieza a anotar lleva el nuevo.

### Relación
Épica #1107. Depende de la #1109. No depende del orden en que se publique el marcador: la API actual ignora el campo. Contrato: `design.md`, D1 y D3, del cambio `escudos-desde-rotamos` de `rotamosAdmin/marcadorVoleibol`.
