// Las opciones de una pieza de patrocinio (S6): un plegado con sus campos y «Quitar». Cada cambio válido se
// guarda al momento; lo que no vale se explica y se conserva lo anterior.
import type {
  Anchor,
  BreaksPiece,
  BumperPiece,
  CarouselPiece,
  ClosingPiece,
  Color,
  FixedPiece,
  Project,
  SponsorPiece,
  SponsorPieceKind,
  SponsorPosition,
  SponsorWindow,
  TickerPiece,
} from '../domain/project';
import { changeSponsorPiece, removeSponsorPiece, togglePieceSponsor, type PieceChange } from '../domain/sponsor-edit';
import { CLOSING_TITLE_MAX, PIECE_LABELS, PIECE_LIMITS } from '../domain/sponsor-pieces';
import type { ProjectStore } from '../services/project-store';
import { formatTime, parseTime } from '../domain/video-time';
import { colorPicker } from './color-picker';
import { element } from '../util/element';
import { choice, errorMessage, numberInput, readNumber, row } from './field';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const ANCHORS: readonly (readonly [Anchor, string])[] = [
  ['top-left', 'Arriba a la izquierda'],
  ['top-center', 'Arriba en el centro'],
  ['top-right', 'Arriba a la derecha'],
  ['middle-left', 'En medio a la izquierda'],
  ['middle-center', 'En el centro'],
  ['middle-right', 'En medio a la derecha'],
  ['bottom-left', 'Abajo a la izquierda'],
  ['bottom-center', 'Abajo en el centro'],
  ['bottom-right', 'Abajo a la derecha'],
];

export interface PiecePanel {
  readonly id: string;
  readonly node: HTMLDetailsElement;
  /** Pone los campos al día con el proyecto, sin pisar el que se está escribiendo. */
  sync(project: Project): void;
}

interface Field<Piece> {
  readonly node: HTMLElement;
  sync(piece: Piece): void;
}

interface Context<Piece> {
  readonly signal: AbortSignal;
  readonly change: (change: PieceChange) => void;
  readonly piece: () => Piece;
}

let counter = 0;
const nextId = (prefix: string) => `${prefix}-${++counter}`;

const round = (value: number) => Math.round(value * 100) / 100;

/** Un número en la unidad que se muestra (`scale` de la que se guarda): vacío o fuera de rango no se guarda. */
function numberField<Piece>(
  label: string,
  [min, max]: readonly [number, number],
  read: (piece: Piece) => number,
  write: (value: number, piece: Piece) => PieceChange | null,
  ctx: Context<Piece>,
  { scale = 1, step = '1' }: { scale?: number; step?: string } = {},
): Field<Piece> {
  const input = numberInput(undefined, min, max);
  input.step = step;
  input.inputMode = 'decimal';
  const error = errorMessage(nextId('sponsor-number-error'), input);
  input.addEventListener('input', () => {
    const typed = readNumber(input);
    if (!Number.isFinite(typed) || typed < min || typed > max) {
      error(`Entre ${min} y ${max}. Se conserva el valor anterior.`);
      return;
    }
    error('');
    const change = write(typed / scale, ctx.piece());
    if (change) ctx.change(change);
  });
  input.addEventListener('change', () => {
    error('');
    input.value = String(round(read(ctx.piece()) * scale));
  });
  return {
    node: element('div', {}, row(label, input, 'short'), error.node),
    sync(piece) {
      if (document.activeElement === input) return;
      input.value = String(round(read(piece) * scale));
      error('');
    },
  };
}

function selectField<Piece, Value extends string>(
  label: string,
  options: readonly (readonly [Value, string])[],
  read: (piece: Piece) => Value,
  write: (value: Value) => PieceChange,
  ctx: Context<Piece>,
): Field<Piece> {
  const select = element(
    'select',
    {},
    ...options.map(([value, text]) => element('option', { value }, text)),
  );
  select.addEventListener('change', () => ctx.change(write(select.value as Value)));
  return {
    node: row(label, select),
    sync(piece) {
      select.value = read(piece);
    },
  };
}

function switchField<Piece>(
  label: string,
  read: (piece: Piece) => boolean,
  write: (value: boolean) => PieceChange,
  ctx: Context<Piece>,
): Field<Piece> {
  const input = element('input', { type: 'checkbox' });
  input.addEventListener('change', () => ctx.change(write(input.checked)));
  return {
    node: element('div', { className: 'ios-row' }, choice(input, label)),
    sync(piece) {
      input.checked = read(piece);
    },
  };
}

function textField<Piece>(
  label: string,
  max: number,
  read: (piece: Piece) => string,
  write: (value: string) => PieceChange,
  ctx: Context<Piece>,
): Field<Piece> {
  const input = element('input', { type: 'text', maxLength: max, autocomplete: 'off' });
  input.addEventListener('input', () => ctx.change(write(input.value)));
  return {
    node: row(label, input),
    sync(piece) {
      if (document.activeElement !== input) input.value = read(piece);
    },
  };
}

function colorField<Piece>(
  label: string,
  read: (piece: Piece) => Color,
  write: (value: Color) => PieceChange,
  ctx: Context<Piece>,
): Field<Piece> {
  const button = element(
    'button',
    { type: 'button', className: 'color-button', ariaLabel: label, ariaHasPopup: 'dialog' },
    element('span', { className: 'color-picker__chip', ariaHidden: 'true' }),
  );
  button.addEventListener('click', () => {
    void colorPicker(read(ctx.piece()), label, ctx.signal).then((color) => {
      if (color !== null) ctx.change(write(color));
    });
  });
  return {
    node: row(label, button),
    sync(piece) {
      button.style.setProperty('--swatch', read(piece));
    },
  };
}

/** Dónde va: junto a qué borde o esquina y a qué distancia, en % del vídeo. */
function positionFields<Piece extends { readonly position: SponsorPosition }>(
  ctx: Context<Piece>,
): Field<Piece>[] {
  const position = (change: Partial<SponsorPosition>): PieceChange =>
    ({ position: { ...ctx.piece().position, ...change } }) as PieceChange;
  return [
    selectField<Piece, Anchor>('Posición', ANCHORS, (piece) => piece.position.anchor, (anchor) => position({ anchor }), ctx),
    numberField('Distancia horizontal (%)', [0, 100], (piece) => piece.position.offsetX, (offsetX) => position({ offsetX }), ctx, { step: '0.1' }),
    numberField('Distancia vertical (%)', [0, 100], (piece) => piece.position.offsetY, (offsetY) => position({ offsetY }), ctx, { step: '0.1' }),
  ];
}

type Range = Extract<SponsorWindow, { kind: 'range' }>;
const RANGE_DEFAULT: Range = { kind: 'range', fromMs: 0, toMs: MINUTE };

/** Todo el vídeo o un intervalo de la grabación, en mm:ss. */
function windowFields<Piece extends { readonly window: SponsorWindow }>(ctx: Context<Piece>): Field<Piece>[] {
  const kind = selectField<Piece, 'all' | 'range'>(
    'Cuándo se ve',
    [
      ['all', 'Todo el vídeo'],
      ['range', 'Un intervalo'],
    ],
    (piece) => piece.window.kind,
    (value) => ({ window: value === 'all' ? { kind: 'all' } : RANGE_DEFAULT }),
    ctx,
  );
  const time = (label: string, key: 'fromMs' | 'toMs'): Field<Piece> => {
    const input = element('input', { autocomplete: 'off', inputMode: 'numeric' });
    const error = errorMessage(nextId('sponsor-time-error'), input);
    const current = (): Range => {
      const { window } = ctx.piece();
      return window.kind === 'range' ? window : RANGE_DEFAULT;
    };
    const shown = () => formatTime(current()[key]).replace(/\.000$/, '');
    input.addEventListener('input', () => {
      const parsed = parseTime(input.value);
      if (!parsed.ok) return error(`${parsed.error} Se conserva el anterior.`);
      const next = { ...current(), [key]: parsed.ms };
      if (next.toMs <= next.fromMs) return error('Tiene que terminar después de empezar. Se conserva el anterior.');
      error('');
      ctx.change({ window: { kind: 'range', fromMs: next.fromMs, toMs: next.toMs } });
    });
    input.addEventListener('change', () => {
      error('');
      input.value = shown();
    });
    const node = element('div', {}, row(label, input, 'short'), error.node);
    return {
      node,
      sync(piece) {
        node.hidden = piece.window.kind !== 'range';
        if (document.activeElement !== input) input.value = shown();
      },
    };
  };
  return [kind, time('Desde (mm:ss)', 'fromMs'), time('Hasta (mm:ss)', 'toMs')];
}

/** Qué patrocinadores muestra la pieza, de entre los del proyecto. */
function sponsorChecks<Piece extends SponsorPiece>(
  ctx: Context<Piece>,
  store: ProjectStore,
): { node: HTMLElement; sync(piece: Piece, project: Project): void } {
  const list = element('div', { className: 'ios-list sponsor-checks' });
  let key = '';
  const node = element('fieldset', { className: 'ios-group' }, element('legend', { className: 'ios-group__title' }, 'Patrocinadores que muestra'), list);
  return {
    node,
    sync(piece, project) {
      const sponsors = project.sponsors ?? [];
      const next = sponsors.map(({ id, name }) => `${id}\n${name}`).join('\n');
      if (next !== key) {
        key = next;
        list.replaceChildren(
          ...(sponsors.length === 0
            ? [element('p', { className: 'ios-row muted' }, 'El proyecto no tiene patrocinadores. Añádelos arriba.')]
            : sponsors.map(({ id, name }) => {
                const input = element('input', { type: 'checkbox', value: id });
                input.addEventListener('change', () =>
                  store.update((current) => togglePieceSponsor(current, ctx.piece().id, id, input.checked)),
                );
                return element('div', { className: 'ios-row' }, choice(input, name));
              })),
        );
      }
      for (const input of list.querySelectorAll('input')) input.checked = piece.sponsorIds.includes(input.value);
    },
  };
}

type Builder<Piece> = (ctx: Context<Piece>) => Field<Piece>[];

const sizeField = <Piece extends { readonly size: number }>(ctx: Context<Piece>) =>
  numberField<Piece>(
    'Tamaño (alto del logo)',
    [PIECE_LIMITS.logoSize.min, PIECE_LIMITS.logoSize.max],
    (piece) => piece.size,
    (size) => ({ size }) as PieceChange,
    ctx,
  );

const BUILDERS: { readonly [Kind in SponsorPieceKind]: Builder<Extract<SponsorPiece, { kind: Kind }>> } = {
  fixed: (ctx: Context<FixedPiece>) => [
    selectField<FixedPiece, FixedPiece['arrangement']>(
      'Si son varios',
      [
        ['row', 'En fila'],
        ['column', 'En columna'],
      ],
      (piece) => piece.arrangement,
      (arrangement) => ({ arrangement }),
      ctx,
    ),
    ...positionFields(ctx),
    sizeField(ctx),
    numberField<FixedPiece>(
      'Opacidad (%)',
      [PIECE_LIMITS.opacity.min * 100, PIECE_LIMITS.opacity.max * 100],
      (piece) => piece.opacity,
      (opacity) => ({ opacity }),
      ctx,
      { scale: 100 },
    ),
    ...windowFields(ctx),
  ],
  carousel: (ctx: Context<CarouselPiece>) => [
    ...positionFields(ctx),
    sizeField(ctx),
    numberField<CarouselPiece>(
      'Cambia cada (segundos)',
      [PIECE_LIMITS.carouselEveryMs.min / SECOND, PIECE_LIMITS.carouselEveryMs.max / SECOND],
      (piece) => piece.everyMs,
      (everyMs) => ({ everyMs }),
      ctx,
      { scale: 1 / SECOND },
    ),
    ...windowFields(ctx),
  ],
  ticker: (ctx: Context<TickerPiece>) => {
    const every = numberField<TickerPiece>(
      'Se ve cada (minutos)',
      [PIECE_LIMITS.tickerEveryMs.min / MINUTE, PIECE_LIMITS.tickerEveryMs.max / MINUTE],
      (piece) => (piece.schedule.kind === 'every' ? piece.schedule.everyMs : MINUTE),
      (everyMs, piece) =>
        piece.schedule.kind === 'every' && piece.schedule.durationMs >= everyMs
          ? null
          : { schedule: { kind: 'every', everyMs, durationMs: piece.schedule.kind === 'every' ? piece.schedule.durationMs : 30 * SECOND } },
      ctx,
      { scale: 1 / MINUTE },
    );
    const lasts = numberField<TickerPiece>(
      'Durante (segundos)',
      [PIECE_LIMITS.tickerDurationMs.min / SECOND, PIECE_LIMITS.tickerDurationMs.max / SECOND],
      (piece) => (piece.schedule.kind === 'every' ? piece.schedule.durationMs : 30 * SECOND),
      (durationMs, piece) =>
        piece.schedule.kind === 'every' && durationMs >= piece.schedule.everyMs
          ? null
          : { schedule: { kind: 'every', everyMs: piece.schedule.kind === 'every' ? piece.schedule.everyMs : 5 * MINUTE, durationMs } },
      ctx,
      { scale: 1 / SECOND },
    );
    const scheduleKind = selectField<TickerPiece, 'always' | 'every'>(
      'Cuándo se ve',
      [
        ['always', 'Siempre'],
        ['every', 'A intervalos'],
      ],
      (piece) => piece.schedule.kind,
      (kind) => ({ schedule: kind === 'always' ? { kind: 'always' } : { kind: 'every', everyMs: 5 * MINUTE, durationMs: 30 * SECOND } }),
      ctx,
    );
    const hideUnlessEvery = (field: Field<TickerPiece>): Field<TickerPiece> => ({
      node: field.node,
      sync(piece) {
        field.node.hidden = piece.schedule.kind !== 'every';
        field.sync(piece);
      },
    });
    return [
      selectField<TickerPiece, TickerPiece['edge']>(
        'Dónde va',
        [
          ['top', 'Arriba'],
          ['bottom', 'Abajo'],
        ],
        (piece) => piece.edge,
        (edge) => ({ edge }),
        ctx,
      ),
      numberField<TickerPiece>(
        'Alto de la franja',
        [PIECE_LIMITS.tickerHeight.min, PIECE_LIMITS.tickerHeight.max],
        (piece) => piece.height,
        (height) => ({ height }),
        ctx,
      ),
      selectField<TickerPiece, TickerPiece['speed']>(
        'Velocidad',
        [
          ['slow', 'Lenta'],
          ['medium', 'Media'],
          ['fast', 'Rápida'],
        ],
        (piece) => piece.speed,
        (speed) => ({ speed }),
        ctx,
      ),
      switchField<TickerPiece>('Mostrar los lemas', (piece) => piece.showSlogans, (showSlogans) => ({ showSlogans }), ctx),
      colorField<TickerPiece>(
        'Color de la franja',
        (piece) => piece.background.color,
        (color) => ({ background: { ...ctx.piece().background, color } }),
        ctx,
      ),
      numberField<TickerPiece>(
        'Opacidad de la franja (%)',
        [0, 100],
        (piece) => piece.background.opacity,
        (opacity, piece) => ({ background: { ...piece.background, opacity } }),
        ctx,
        { scale: 100 },
      ),
      scheduleKind,
      hideUnlessEvery(every),
      hideUnlessEvery(lasts),
    ];
  },
  bumper: (ctx: Context<BumperPiece>) => [
    ...positionFields(ctx),
    numberField<BumperPiece>(
      'Dura (segundos)',
      [PIECE_LIMITS.bumperDurationMs.min / SECOND, PIECE_LIMITS.bumperDurationMs.max / SECOND],
      (piece) => piece.durationMs,
      (durationMs) => ({ durationMs }),
      ctx,
      { scale: 1 / SECOND },
    ),
    numberField<BumperPiece>(
      'Sale cada (minutos)',
      [PIECE_LIMITS.bumperEveryMs.min / MINUTE, PIECE_LIMITS.bumperEveryMs.max / MINUTE],
      (piece) => piece.everyMs,
      (everyMs) => ({ everyMs }),
      ctx,
      { scale: 1 / MINUTE },
    ),
  ],
  breaks: (ctx: Context<BreaksPiece>) => [
    switchField<BreaksPiece>('En los tiempos muertos', (piece) => piece.timeouts, (timeouts) => ({ timeouts }), ctx),
    switchField<BreaksPiece>('Entre sets', (piece) => piece.betweenSets, (betweenSets) => ({ betweenSets }), ctx),
    numberField<BreaksPiece>(
      'Dura en un tiempo muerto (segundos)',
      [PIECE_LIMITS.timeoutMs.min / SECOND, PIECE_LIMITS.timeoutMs.max / SECOND],
      (piece) => piece.timeoutMs,
      (timeoutMs) => ({ timeoutMs }),
      ctx,
      { scale: 1 / SECOND },
    ),
  ],
  closing: (ctx: Context<ClosingPiece>) => [
    textField<ClosingPiece>('Título', CLOSING_TITLE_MAX, (piece) => piece.title, (title) => ({ title }), ctx),
    numberField<ClosingPiece>(
      'Dura (segundos)',
      [PIECE_LIMITS.closingMs.min / SECOND, PIECE_LIMITS.closingMs.max / SECOND],
      (piece) => piece.durationMs,
      (durationMs) => ({ durationMs }),
      ctx,
      { scale: 1 / SECOND },
    ),
  ],
};

/** El plegado de una pieza. `removed` avisa cuando se quita, para dejar el foco en un sitio sensato. */
export function createPiecePanel(
  store: ProjectStore,
  signal: AbortSignal,
  initial: SponsorPiece,
  removed: () => void,
): PiecePanel {
  const { id } = initial;
  const find = () => store.state.project?.sponsorPieces?.find((piece) => piece.id === id) ?? initial;
  const ctx: Context<SponsorPiece> = {
    signal,
    piece: find,
    change: (change) => store.update((project) => changeSponsorPiece(project, id, change)),
  };
  // Cada tipo ve su pieza con su forma; aquí solo se sabe que coincide.
  const fields = (BUILDERS[initial.kind] as Builder<SponsorPiece>)(ctx);
  const checks = sponsorChecks(ctx, store);
  const remove = element('button', { type: 'button', className: 'button button--destructive' }, 'Quitar');
  remove.addEventListener('click', () => {
    store.update((project) => removeSponsorPiece(project, id));
    removed();
  });
  const title = element('span', {}, PIECE_LABELS[initial.kind]);
  const node = element(
    'details',
    { className: 'cover-panel sponsor-piece' },
    element('summary', {}, title),
    element(
      'div',
      { className: 'cover-panel__body' },
      checks.node,
      element('div', { className: 'ios-list' }, ...fields.map(({ node: field }) => field)),
      element('div', { className: 'ios-row actions' }, remove),
    ),
  );
  return {
    id,
    node,
    sync(project) {
      const piece = project.sponsorPieces?.find((candidate) => candidate.id === id);
      if (!piece) return;
      for (const field of fields) field.sync(piece);
      checks.sync(piece, project);
      const count = piece.sponsorIds.length;
      title.textContent = `${PIECE_LABELS[piece.kind]} · ${count === 1 ? '1 patrocinador' : `${count} patrocinadores`}`;
    },
  };
}
