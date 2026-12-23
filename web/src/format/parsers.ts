// Piezas para validar datos de fuera: comprueban un valor y lo devuelven con su tipo, o lanzan un
// `PackageError` que dice dónde está el problema.
import type { PerTeam } from '../domain/project';
import { PackageError } from './package-error';

/** Comprueba un valor y lo devuelve con su tipo; `path` dice dónde está, para el error. */
export type Parser<T> = (value: unknown, path: string) => T;

export function invalid(path: string): PackageError {
  return new PackageError(`El paquete contiene datos que faltan o no son válidos: ${path}.`);
}

export function check<T>(test: (value: unknown) => boolean): Parser<T> {
  return (value, path) => {
    if (!test(value)) throw invalid(path);
    return value as T;
  };
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function object<T extends object>(fields: { readonly [K in keyof T]-?: Parser<T[K]> }): Parser<T> {
  const parsers = Object.entries<Parser<unknown>>(fields);
  return (value, path) => {
    if (!isObject(value)) throw invalid(path);
    return Object.fromEntries(
      parsers.map(([key, parse]) => [key, parse(value[key], `${path} → ${key}`)]),
    ) as T;
  };
}

export function list<T>(item: Parser<T>): Parser<readonly T[]> {
  return (value, path) => {
    if (!Array.isArray(value)) throw invalid(path);
    return value.map((element, index) => item(element, `${path} → ${index + 1}`));
  };
}

/** Lista sin identificadores repetidos. */
export function listById<T extends { readonly id: string }>(item: Parser<T>): Parser<readonly T[]> {
  const parse = list(item);
  return (value, path) => {
    const items = parse(value, path);
    if (new Set(items.map((element) => element.id)).size < items.length) throw invalid(path);
    return items;
  };
}

/** Elige el parser según un campo del objeto. */
export function variant<T>(key: string, variants: Readonly<Record<string, Parser<T>>>): Parser<T> {
  const parsers = new Map<unknown, Parser<T>>(Object.entries(variants));
  return (value, path) => {
    const parse = isObject(value) ? parsers.get(value[key]) : undefined;
    if (!parse) throw invalid(`${path} → ${key}`);
    return parse(value, path);
  };
}

export function nullable<T>(parse: Parser<T>): Parser<T | null> {
  return (value, path) => (value === null ? null : parse(value, path));
}

/** Para los campos añadidos sin cambiar la versión del esquema. */
export function optional<T>(parse: Parser<T>, missing: T): Parser<T> {
  return (value, path) => (value === undefined ? missing : parse(value, path));
}

/** Sin las claves de los campos opcionales que faltan, como en el modelo. */
export function withoutMissing<T extends object>(parse: Parser<T>): Parser<T> {
  return (value, path) => {
    const fields = Object.entries(parse(value, path));
    return Object.fromEntries(fields.filter(([, field]) => field !== undefined)) as T;
  };
}

export function oneOf<const T>(...values: readonly T[]): Parser<T> {
  return check((value) => values.includes(value as T));
}

export function string(test: (value: string) => boolean): Parser<string> {
  return check((value) => typeof value === 'string' && test(value));
}

export function number(min: number, max: number): Parser<number> {
  return check((value) => typeof value === 'number' && value >= min && value <= max);
}

export function integer(min: number, max = Number.MAX_SAFE_INTEGER): Parser<number> {
  const inRange = number(min, max);
  return (value, path) => {
    if (!Number.isSafeInteger(value)) throw invalid(path);
    return inRange(value, path);
  };
}

export function perTeam<T>(parse: Parser<T>): Parser<PerTeam<T>> {
  return object<PerTeam<T>>({ A: parse, B: parse });
}

export const text = string(() => true);
export const filled = string((value) => value.trim() !== '');
export const flag = check<boolean>((value) => typeof value === 'boolean');
/** Forma parte de las direcciones de la aplicación. */
export const id = string((value) => /^[\w-]{1,64}$/.test(value));
export const color = string((value) => /^#[\da-f]{6}$/i.test(value));
export const timestamp = string(
  (value) => /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value) && !Number.isNaN(Date.parse(value)),
);
export const teamId = oneOf('A', 'B');
export const score = perTeam(integer(0));
/** Los límites del diseñador son más estrechos; este solo evita disparates. */
export const measure = number(0, 10_000);
export const percent = number(0, 100);
