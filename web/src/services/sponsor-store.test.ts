import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePng, sampleSponsor } from '../domain/sponsor.testing';
import { MemorySponsorRepository } from './memory-repositories.testing';
import type { Rasterize } from './logo-loader';
import { SponsorStore, type AskRepeated } from './sponsor-store';

const PIXELS = { width: 1, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255]) };
const NEW_LOGO = fakePng(8, 8);
const rasterize = () => vi.fn<Rasterize>(async () => ({ logo: NEW_LOGO, pixels: PIXELS }));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let times = 0;
let repository: MemorySponsorRepository;
const store = (rasterizer: Rasterize = rasterize()) =>
  new SponsorStore(
    repository,
    rasterizer,
    () => new Date(Date.UTC(2026, 11, 16, 10, 0, times++)),
  );

beforeEach(() => {
  times = 0;
  repository = new MemorySponsorRepository();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('alta', () => {
  it('guarda el patrocinador con su logo y lo ofrece en la lista', async () => {
    const sponsors = store();
    const result = await sponsors.add({ name: 'Panadería Goxua', slogan: 'Pan de siempre', file: new Blob([PNG]) });

    expect(result).toEqual({
      ok: true,
      sponsor: expect.objectContaining({ name: 'Panadería Goxua', slogan: 'Pan de siempre', logo: NEW_LOGO }),
    });
    expect((await sponsors.list()).map(({ name }) => name)).toEqual(['Panadería Goxua']);
  });

  it('rechaza un nombre vacío sin decodificar el logo', async () => {
    const rasterizer = rasterize();
    const sponsors = store(rasterizer);

    const result = await sponsors.add({ name: '  ', slogan: '', file: new Blob([PNG]) });

    expect(result).toEqual({ ok: false, error: expect.stringContaining('nombre') });
    expect(rasterizer).not.toHaveBeenCalled();
    expect(await sponsors.list()).toEqual([]);
  });

  it('rechaza un alta sin logo', async () => {
    const result = await store().add({ name: 'Goxua', slogan: '' });
    expect(result).toEqual({ ok: false, error: expect.stringContaining('logo') });
  });

  it('rechaza un texto renombrado como .png y no guarda nada', async () => {
    const rasterizer = rasterize();
    const sponsors = store(rasterizer);
    const fake = new File(['esto no es una imagen'], 'logo.png', { type: 'image/png' });

    const result = await sponsors.add({ name: 'Goxua', slogan: '', file: fake });

    expect(result).toEqual({ ok: false, error: expect.stringContaining('no es una imagen') });
    expect(rasterizer).not.toHaveBeenCalled();
    expect(await sponsors.list()).toEqual([]);
  });

  it('de un SVG con script solo guarda el PNG que sale del dibujo', async () => {
    const rasterizer = rasterize();
    const sponsors = store(rasterizer);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';

    const result = await sponsors.add({ name: 'Goxua', slogan: '', file: new File([svg], 'logo.png') });

    expect(rasterizer.mock.calls[0]![0].type).toBe('image/svg+xml');
    expect(result.ok && result.sponsor.logo).toEqual(NEW_LOGO);
    expect((await sponsors.list())[0]!.logo.png).toEqual(NEW_LOGO.png);
  });
});

describe('edición y baja', () => {
  it('cambia el nombre y el lema y conserva el logo si no se elige otro', async () => {
    const sponsors = store();
    const added = await sponsors.add({ name: 'Goxua', slogan: '', file: new Blob([PNG]) });
    const id = added.ok ? added.sponsor.id : '';

    const result = await sponsors.update(id, { name: 'Goxua S. L.', slogan: 'Pan' });

    expect(result).toEqual({
      ok: true,
      sponsor: expect.objectContaining({ name: 'Goxua S. L.', slogan: 'Pan', logo: NEW_LOGO }),
    });
    // La fecha avanza, para ofrecer «Actualizar desde la biblioteca».
    expect(result.ok && result.sponsor.updatedAt > (added.ok ? added.sponsor.updatedAt : '')).toBe(true);
  });

  it('un logo nuevo inválido no cambia nada', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const sponsors = store();
    const added = await sponsors.add({ name: 'Goxua', slogan: '', file: new Blob([PNG]) });
    const id = added.ok ? added.sponsor.id : '';

    const result = await sponsors.update(id, { name: 'Otro', slogan: '', file: new File(['texto'], 'x.png') });

    expect(result.ok).toBe(false);
    expect((await sponsors.list()).map(({ name }) => name)).toEqual(['Goxua']);
  });

  it('editar uno que ya no existe lo explica', async () => {
    const result = await store().update('no', { name: 'Goxua', slogan: '' });
    expect(result).toEqual({ ok: false, error: expect.stringContaining('ya no está') });
  });

  it('quitar uno lo saca de la lista', async () => {
    const sponsors = store();
    const added = await sponsors.add({ name: 'Goxua', slogan: '', file: new Blob([PNG]) });
    await sponsors.remove(added.ok ? added.sponsor.id : '');
    expect(await sponsors.list()).toEqual([]);
  });
});

describe('importar', () => {
  const ask = (choice: 'replace' | 'both' | 'cancel') => vi.fn<AskRepeated>(async () => choice);

  async function withLibrary(...names: string[]): Promise<SponsorStore> {
    const sponsors = store();
    await repository.save(names.map((name) => sampleSponsor(name)));
    return sponsors;
  }

  it('añade los que no están, sin preguntar', async () => {
    const sponsors = await withLibrary('Uno');
    const question = ask('cancel');

    const outcome = await sponsors.importSponsors([sampleSponsor('Dos')], question);

    expect(outcome).toEqual({ added: 1, replaced: 0, cancelled: false });
    expect(question).not.toHaveBeenCalled();
    expect((await sponsors.list()).map(({ name }) => name)).toEqual(['Dos', 'Uno']);
  });

  it('con el mismo nombre, sustituir conserva el identificador y avanza la fecha', async () => {
    const sponsors = await withLibrary('Goxua');
    const imported = sampleSponsor('goxua', { id: 'otro', slogan: 'Nuevo', logo: fakePng(9, 9) });

    const outcome = await sponsors.importSponsors([imported], ask('replace'));

    expect(outcome).toEqual({ added: 0, replaced: 1, cancelled: false });
    const [only, ...rest] = await sponsors.list();
    expect(rest).toEqual([]);
    expect(only).toEqual(expect.objectContaining({ id: 'goxua', slogan: 'Nuevo', logo: fakePng(9, 9) }));
    expect(only!.updatedAt > '2026-12-01T10:00:00.000Z').toBe(true);
  });

  it('con el mismo nombre, conservar los dos guarda ambos con identificadores distintos', async () => {
    const sponsors = await withLibrary('Goxua');

    const outcome = await sponsors.importSponsors([sampleSponsor('Goxua')], ask('both'));

    expect(outcome).toEqual({ added: 1, replaced: 0, cancelled: false });
    const all = await sponsors.list();
    expect(all).toHaveLength(2);
    expect(new Set(all.map(({ id }) => id)).size).toBe(2);
  });

  it('pregunta con el patrocinador de la biblioteca y el del archivo', async () => {
    const sponsors = await withLibrary('Goxua');
    const question = ask('both');
    await sponsors.importSponsors([sampleSponsor('Goxua', { id: 'x' })], question);
    expect(question).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'goxua' }),
      expect.objectContaining({ id: 'x' }),
    );
  });

  it('cancelar deja la biblioteca como estaba, aunque ya hubiera añadido otros', async () => {
    const sponsors = await withLibrary('Goxua');

    const outcome = await sponsors.importSponsors(
      [sampleSponsor('Nuevo'), sampleSponsor('Goxua', { id: 'x' })],
      ask('cancel'),
    );

    expect(outcome).toEqual({ added: 0, replaced: 0, cancelled: true });
    expect((await sponsors.list()).map(({ name }) => name)).toEqual(['Goxua']);
  });

  it('un identificador ya en uso por otro nombre recibe uno nuevo', async () => {
    const sponsors = await withLibrary('Goxua');

    await sponsors.importSponsors([sampleSponsor('Otro', { id: 'goxua' })], ask('cancel'));

    const all = await sponsors.list();
    expect(all.map(({ name }) => name)).toEqual(['Goxua', 'Otro']);
    expect(all.find(({ name }) => name === 'Goxua')!.id).toBe('goxua');
    expect(all.find(({ name }) => name === 'Otro')!.id).not.toBe('goxua');
  });
});
