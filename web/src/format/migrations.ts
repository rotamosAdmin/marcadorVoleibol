// Adaptan al esquema actual los paquetes de versiones anteriores (D7).
import { SCHEMA_VERSION } from '../domain/package-format';
import { DEFAULT_PRESENTATION } from '../domain/presentation';

/** Contenido de los archivos de origen, aún sin validar. */
export interface RawPackage {
  readonly project: unknown;
  readonly scoreboard: unknown;
}

/** Lleva un paquete de una versión a la siguiente. No debe dar por hecho que sea correcto. */
export type Migration = (raw: RawPackage) => RawPackage;

/** La primera lleva de la versión 1 a la 2, y así sucesivamente. */
const MIGRATIONS: readonly Migration[] = [
  toVersion2,
  toVersion3,
  toVersion4,
  toVersion5,
  toVersion6,
  toVersion7,
  toVersion8,
];

export function migrate(
  raw: RawPackage,
  from: number,
  migrations = MIGRATIONS,
  to = SCHEMA_VERSION,
): RawPackage {
  return migrations.slice(from - 1, to - 1).reduce((current, step) => step(current), raw);
}

/** Lo mismo para un proyecto guardado en el navegador, que lleva dentro sus diseños. */
export function migrateStored(project: unknown, from: number): unknown {
  return edit(project, ({ designs, ...rest }) => {
    const migrated = migrate({ project: rest, scoreboard: { designs } }, from);
    return { ...(migrated.project as Fields), ...(migrated.scoreboard as Fields) };
  });
}

/** Tiempos muertos, nombre que se muestra y posición en porcentaje. */
function toVersion2({ project, scoreboard }: RawPackage): RawPackage {
  const timeouts = { A: 0, B: 0 };
  const maxTimeouts = 2;

  let hasShortName = false;
  edit(project, ({ teams }) =>
    edit(teams, ({ A, B }) => {
      for (const team of [A, B]) edit(team, ({ shortName }) => (hasShortName ||= !!shortName));
    }),
  );

  return {
    project: edit(project, (fields) => ({
      ...fields,
      rules: edit(fields.rules, (rules) => ({
        ...rules,
        sets: editEach(rules.sets, (set) => ({ ...set, maxTimeouts })),
      })),
      initialState: edit(fields.initialState, (initial) => ({ ...initial, timeouts })),
      events: editEach(fields.events, (event) =>
        event.type === 'set_start'
          ? { ...event, payload: edit(event.payload, (start) => ({ ...start, maxTimeouts, timeouts })) }
          : event,
      ),
    })),
    scoreboard: edit(scoreboard, (file) => ({
      ...file,
      designs: editEach(file.designs, (design) => ({
        ...design,
        // El compacto mostraba la abreviatura de los equipos sin nombre corto.
        nameStyle: design.layout === 'compact' && !hasShortName ? 'abbreviation' : 'short',
        visible: edit(design.visible, (visible) => ({
          ...visible,
          timeouts: true,
          timeoutNotice: true,
        })),
        position: edit(design.position, ({ marginX, marginY, ...position }) => ({
          ...position,
          offsetX: marginToPercent(marginX, 1920),
          offsetY: marginToPercent(marginY, 1080),
        })),
      })),
    })),
  };
}

/** Datos de la presentación, vacíos y sin activar (F3). */
function toVersion3({ project, scoreboard }: RawPackage): RawPackage {
  return {
    project: edit(project, (fields) => ({
      ...fields,
      match: edit(fields.match, (match) => ({ ...match, time: '', venue: '', note: '' })),
      teams: edit(fields.teams, (teams) => ({
        ...teams,
        A: edit(teams.A, (team) => ({ ...team, players: [] })),
        B: edit(teams.B, (team) => ({ ...team, players: [] })),
      })),
      presentation: DEFAULT_PRESENTATION,
    })),
    scoreboard,
  };
}

/** El amistoso y el fin del partido son nuevos: lo de la versión 3 vale tal cual (D6). */
function toVersion4(raw: RawPackage): RawPackage {
  return raw;
}

/** La portada personalizada es opcional: sin ella, la «Clásica» de siempre (P1). */
function toVersion5(raw: RawPackage): RawPackage {
  return raw;
}

/** Los patrocinadores son opcionales: sin ellos, el vídeo de siempre (S5 de `patrocinadores-en-el-video`). */
function toVersion6(raw: RawPackage): RawPackage {
  return raw;
}

/** «Jugar todos los sets» es opcional: sin él, el partido termina al tener ganador (T1). */
function toVersion7(raw: RawPackage): RawPackage {
  return raw;
}

/** La rotación, los cambios y los fallos de saque son nuevos: lo de la versión 7 vale tal cual (D8). */
function toVersion8(raw: RawPackage): RawPackage {
  return raw;
}

/** En un vídeo 16:9. Los márgenes se limitaban al 45 % de su lado. */
function marginToPercent(margin: unknown, side: number): unknown {
  return typeof margin === 'number' ? Math.min((margin / side) * 100, 45) : margin;
}

type Fields = Readonly<Record<string, unknown>>;

/** Lo que no sea un objeto se deja como está: lo rechazará la validación. */
function edit(value: unknown, change: (fields: Fields) => unknown): unknown {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
  return isObject ? change(value as Fields) : value;
}

function editEach(value: unknown, change: (fields: Fields) => unknown): unknown {
  return Array.isArray(value) ? value.map((item) => edit(item, change)) : value;
}
