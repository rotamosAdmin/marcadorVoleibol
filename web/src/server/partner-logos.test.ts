// Escudos de los partidos de los clubes (`escudos-desde-rotamos`, grupo 1), por sus rutas. La descarga
// se prueba contra un servidor de verdad.
import { createHash } from 'node:crypto';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newEditKey, type CloudMatchRecord } from '../domain/live-cloud';
import { fromCloudRecord, scorePoint } from '../domain/live-match';
import { MAX_LOGO_URL_LENGTH, type PartnerMatchLinks } from '../domain/partner-match';
import { liveApi, LOGO_CACHE, type LiveApi } from './live-api';
import { routeLiveApi } from './live-router';
import { Clock, MemoryLimits, MemoryStore } from './memory-store';
import { downloadLogo, MAX_PARTNER_LOGO_BYTES, parseLogoSources, type LogoImage } from './partner-logos';
import { parsePartners } from './partners';
import { LIMITS } from './rate-limits';

const BASE = 'https://volleyscore.test';
const DEVICE = '11111111-1111-4111-8111-111111111111';
const OTHER_DEVICE = '22222222-2222-4222-8222-222222222222';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const TOKENS = `cv-marea:${hash('marea')},cv-norte:${hash('norte')}`;
const MAREA = 'https://marea.supabase.co/storage/v1/object/public/';
const NORTE = 'https://norte.supabase.co/storage/v1/object/public/';
const CLUB = `${MAREA}club/escudo.png`;
const RIVAL = `${MAREA}rivales/norte.png?v=2`;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

let store: MemoryStore;
let limits: MemoryLimits;
let api: LiveApi;
const fetchLogo = vi.fn<(url: string) => Promise<LogoImage | null>>();

const apiWith = (logoUrls: string | undefined) =>
  liveApi({
    store,
    limits,
    partners: parsePartners(TOKENS),
    logoSources: parseLogoSources(logoUrls, () => {}),
    fetchLogo,
    webUrl: BASE,
  });

beforeEach(() => {
  const clock = new Clock();
  store = new MemoryStore(clock);
  limits = new MemoryLimits(clock);
  api = apiWith(`cv-marea=${MAREA},cv-norte=${NORTE}`);
  fetchLogo.mockReset().mockResolvedValue({ bytes: PNG, type: 'image/png' });
});

const call = (method: string, path: string, headers: Record<string, string> = {}, body?: unknown) =>
  routeLiveApi(
    api,
    new Request(BASE + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
    { origin: '1.2.3.4' },
  );
const wanted = (A?: unknown, B?: unknown) => ({
  id: crypto.randomUUID() as string,
  teams: { A: { name: 'CV Marea', logoUrl: A }, B: { name: 'CV Norte', logoUrl: B } },
  bestOf: 3,
});
const create = (body: unknown, key: string, token = 'marea') =>
  call('POST', '/api/partner/matches', { Authorization: `Bearer ${token}`, 'X-Edit-Key': key }, body);
/** Crea el partido, que nunca falla por un escudo, y devuelve su código. */
async function created(A?: unknown, B?: unknown, token?: string): Promise<string> {
  const response = await create(wanted(A, B), newEditKey(), token);
  expect(response.status).toBe(201);
  return ((await response.json()) as PartnerMatchLinks).code;
}
const record = async (code: string) => (await (await call('GET', `/api/log/${code}`)).json()) as CloudMatchRecord;
const logo = (code: string, team = 'A') => call('GET', `/api/logo/${code}/${team}`);

describe('escudos al crear el partido', () => {
  it('guarda las direcciones de los dos, fuera del partido', async () => {
    const saved = await record(await created(CLUB, RIVAL));
    expect(saved.logos).toEqual({ A: CLUB, B: RIVAL });
    expect(JSON.stringify(saved.match)).not.toContain('supabase');
  });

  it('guarda solo el que hay', async () => {
    expect((await record(await created(undefined, RIVAL))).logos).toEqual({ B: RIVAL });
  });

  it.each<[string, unknown]>([
    ['no es una dirección', 'escudo.png'],
    ['no es un texto', 7],
    ['vacía', ''],
    ['demasiado larga', MAREA.padEnd(MAX_LOGO_URL_LENGTH + 1, 'x')],
    ['demasiado larga al normalizarla', `${MAREA}${'ñ'.repeat(200)}`],
    ['de otro club', `${NORTE}club/escudo.png`],
    ['de otro sitio', 'https://example.com/escudo.png'],
    ['http', CLUB.replace('https:', 'http:')],
    ['sale con ..', `${MAREA}../../../auth/v1/settings`],
    ['sale con .. codificado', `${MAREA}%2e%2e/%2E%2E/privado.png`],
    ['barra codificada', `${MAREA}..%2f..%2fprivado.png`],
    ['usuario en la dirección', CLUB.replace('https://', 'https://yo:clave@')],
    ['el club, como usuario de otro dominio', 'https://marea.supabase.co@example.com/storage/v1/object/public/x.png'],
    ['otro puerto', CLUB.replace('.co/', '.co:8443/')],
  ])('crea el partido sin el escudo si la dirección no se admite: %s', async (_, url) => {
    const code = await created(url, RIVAL);
    expect((await record(code)).logos).toEqual({ B: RIVAL });
    expect((await logo(code)).status).toBe(404);
    expect(fetchLogo).not.toHaveBeenCalled();
  });

  it('admite una de la longitud máxima', async () => {
    const url = MAREA.padEnd(MAX_LOGO_URL_LENGTH, 'x');
    expect((await record(await created(url))).logos).toEqual({ A: url });
  });

  it('sin la variable, o sin entrada para ese club, no hay escudos', async () => {
    api = apiWith(undefined);
    expect(await record(await created(CLUB, RIVAL))).not.toHaveProperty('logos');
    api = apiWith(`cv-norte=${NORTE}`);
    expect(await record(await created(CLUB, RIVAL))).not.toHaveProperty('logos');
  });

  it('un partido sin escudos se guarda igual que antes', async () => {
    const code = await created();
    expect(Object.keys(await record(code))).toEqual(['code', 'match']);
    const edit = [...store.entries].find(([key]) => key.startsWith('live:edit:'))![1].value;
    expect(Object.keys(JSON.parse(edit) as object)).toEqual(['keyHash', 'deviceId', 'code', 'revision']);
  });

  it('repetir la creación conserva los de la primera vez', async () => {
    const body = wanted(CLUB);
    const key = newEditKey();
    const { code } = (await (await create(body, key)).json()) as PartnerMatchLinks;
    const again = await create({ ...wanted(RIVAL, RIVAL), id: body.id }, key);
    expect(again.status).toBe(200);
    expect((await record(code)).logos).toEqual({ A: CLUB });
  });

  it('sobreviven a los envíos y al relevo, aunque el móvil no los conozca', async () => {
    const body = wanted(CLUB, RIVAL);
    const key = newEditKey();
    const { code } = (await (await create(body, key)).json()) as PartnerMatchLinks;
    for (const deviceId of [DEVICE, OTHER_DEVICE]) {
      const control = await call('POST', `/api/matches/${body.id}/control`, { 'X-Edit-Key': key }, { deviceId });
      const taken = (await control.json()) as CloudMatchRecord;
      const match = scorePoint(fromCloudRecord(body.id, key, { code, match: taken.match }), 'A');
      const sent = await call('PUT', `/api/matches/${body.id}`, { 'X-Edit-Key': key }, { deviceId, match });
      expect(sent.status).toBe(200);
      const saved = await record(code);
      expect(saved.match.revision).toBe(match.revision);
      expect(saved.logos).toEqual({ A: CLUB, B: RIVAL });
    }
  });
});

describe('PARTNER_LOGO_URLS', () => {
  it('descarta lo mal escrito con un aviso, sin afectar a lo demás', () => {
    const warn = vi.fn();
    const bad = [
      'sin-prefijo',
      'x=http://x.supabase.co/',
      'x=https://x.supabase.co/public',
      'x=https://x.supabase.co',
      'x=https://yo@x.supabase.co/',
      'x=https://x.supabase.co/?a=/',
      'x=https://x.supabase.co/#/',
      '=https://x.supabase.co/',
    ];
    expect(parseLogoSources([` cv-marea=${MAREA} `, ...bad, ''].join(), warn)).toEqual([
      { name: 'cv-marea', prefix: MAREA },
    ]);
    expect(warn.mock.calls.flat()).toEqual(bad.map((_, i) => expect.stringContaining(`la entrada ${i + 2} `)));
    expect(parseLogoSources(undefined, warn)).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(bad.length);
  });
});

describe('GET /api/logo/<código>/<A|B>', () => {
  it('da la imagen de cada equipo, que guarda la CDN y puede leer el ejecutable', async () => {
    const code = await created(CLUB, RIVAL);
    const response = await logo(code.toLowerCase());
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG);
    expect(Object.fromEntries(response.headers)).toEqual({
      'content-type': 'image/png',
      'cache-control': LOGO_CACHE,
      'x-content-type-options': 'nosniff',
      'access-control-allow-origin': '*',
    });
    await logo(code, 'B');
    expect(fetchLogo.mock.calls).toEqual([[CLUB], [RIVAL]]);
    expect((await call('OPTIONS', `/api/logo/${code}/A`)).status).toBe(204);
  });

  it('404 sin ese escudo, sin ese equipo o sin partido, sin descargar nada', async () => {
    const code = await created(CLUB);
    const missing = [logo(code, 'B'), logo(code, 'C'), logo(code, '%E0'), logo('ABCDEF'), logo('%E0')];
    for (const response of await Promise.all(missing)) {
      expect(response.status).toBe(404);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    }
    expect(fetchLogo).not.toHaveBeenCalled();
  });

  it('502, sin guardarse en la CDN, si no se puede descargar', async () => {
    fetchLogo.mockResolvedValue(null);
    const response = await logo(await created(CLUB));
    expect(response.status).toBe(502);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('cuenta en el límite de lecturas, y rechazada no descarga', async () => {
    const code = await created(CLUB);
    for (let i = 0; i < LIMITS.read.requests; i++) expect((await logo(code)).status).toBe(200);
    expect((await logo(code)).status).toBe(429);
    expect(fetchLogo).toHaveBeenCalledTimes(LIMITS.read.requests);
  });

  it('probar códigos bloquea; pedir un escudo que falta, no', async () => {
    const code = await created(CLUB);
    for (let i = 0; i <= LIMITS.miss.requests; i++) expect((await logo(code, 'B')).status).toBe(404);
    for (let i = 0; i < LIMITS.miss.requests; i++) expect((await logo('ABCDEF')).status).toBe(404);
    expect((await logo('ABCDEF')).status).toBe(429);
    expect((await logo(code)).status).toBe(429);
  });
});

describe('descargar un escudo', () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });
  const serve = async (listener: RequestListener) => {
    server = createServer(listener);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/escudo`;
  };

  it.each([
    ['image/png', PNG],
    ['image/jpeg', JPEG],
    ['image/webp', WEBP],
  ])('el tipo sale del contenido: %s', async (type, bytes) => {
    const url = await serve((_, response) => response.writeHead(200, { 'Content-Type': 'text/html' }).end(bytes));
    expect(await downloadLogo(url)).toEqual({ bytes, type });
  });

  it.each([
    ['una página', '<!doctype html><script>alert(1)</script>'],
    ['un SVG', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
    ['nada', ''],
  ])('no admite %s, aunque diga que es un PNG', async (_, body) => {
    const url = await serve((_, response) => response.writeHead(200, { 'Content-Type': 'image/png' }).end(body));
    expect(await downloadLogo(url)).toBeNull();
  });

  it('no admite un error, aunque lleve una imagen, ni un servidor que no responde', async () => {
    const url = await serve((_, response) => response.writeHead(404).end(PNG));
    expect(await downloadLogo(url)).toBeNull();
    server!.closeAllConnections();
    await new Promise((resolve) => server!.close(resolve));
    expect(await downloadLogo(url)).toBeNull();
  });

  it('no sigue redirecciones', async () => {
    const asked: string[] = [];
    const url = await serve((request, response) => {
      asked.push(request.url!);
      if (request.url === '/escudo') response.writeHead(302, { Location: '/otro' }).end();
      else response.end(PNG);
    });
    expect(await downloadLogo(url)).toBeNull();
    expect(asked).toEqual(['/escudo']);
  });

  it('admite el tamaño máximo y corta lo que pasa de él aunque no lo anuncie', async () => {
    let extra = 0;
    const url = await serve((_, response) => {
      // Sin `Content-Length`: con `write`, va por trozos.
      response.write(PNG);
      response.end(new Uint8Array(MAX_PARTNER_LOGO_BYTES - PNG.length + extra));
    });
    expect((await downloadLogo(url))?.bytes).toHaveLength(MAX_PARTNER_LOGO_BYTES);
    extra = 1;
    expect(await downloadLogo(url)).toBeNull();
  });

  it('deja de esperar al acabar el plazo, también a mitad de la imagen', async () => {
    const silent = await serve(() => {});
    expect(await downloadLogo(silent, 100)).toBeNull();
    server!.closeAllConnections();
    server!.close();
    const stuck = await serve((_, response) => void response.write(PNG));
    expect(await downloadLogo(stuck, 100)).toBeNull();
  });
});
