import { describe, expect, it } from 'vitest';
import type { SizeLimitEstimate, SizeLimitOption } from '../services/desktop';
import { confirmationMessage, describeLimit, describeProposal } from './size-limit-text';

const GB = 1024 ** 3;

const option = (patch: Partial<SizeLimitOption> = {}): SizeLimitOption => ({
  width: 3840,
  height: 2160,
  shortSide: null,
  level: 'good',
  estimatedBytes: 2 * GB,
  ...patch,
});

const limit = (patch: Partial<SizeLimitEstimate> = {}): SizeLimitEstimate => ({
  ...option(),
  fits: true,
  minimumBytes: 100_000_000,
  unneeded: false,
  approximate: false,
  proposal: null,
  neededBytes: null,
  ...patch,
});

describe('describeLimit', () => {
  it('dice el nivel y el peso estimado', () => {
    expect(describeLimit(limit(), false)).toEqual(['Sin pérdida apreciable. Pesará unos 2,0 GB.']);
    expect(describeLimit(limit({ level: 'some' }), false)[0]).toBe('Se nota algo. Pesará unos 2,0 GB.');
    expect(describeLimit(limit({ level: 'poor' }), false)[0]).toBe('Se verá bastante peor. Pesará unos 2,0 GB.');
  });

  it('nunca promete que sea igual al original', () => {
    for (const level of ['good', 'some', 'poor'] as const) {
      expect(describeLimit(limit({ level }), false).join(' ')).not.toMatch(/igual|idéntic/i);
    }
  });

  it('si sobra peso, dice que no llegará al máximo', () => {
    expect(describeLimit(limit({ unneeded: true, estimatedBytes: GB }), false)).toEqual([
      'Sin pérdida apreciable. Con ese máximo sobra: pesará unos 1,0 GB, sin llegar a él.',
    ]);
  });

  it('avisa de que es aproximado si no se sabe el audio', () => {
    expect(describeLimit(limit({ approximate: true }), false)).toHaveLength(2);
  });

  it('con la resolución propuesta aceptada, dice cuál y cómo queda', () => {
    const proposal = option({ width: 1920, height: 1080, shortSide: 1080, level: 'good', estimatedBytes: 1.9 * GB });
    expect(describeLimit(limit({ level: 'poor', proposal }), true)).toEqual([
      'Se generará con 1920×1080, en vez de 3840×2160.',
      'Sin pérdida apreciable. Pesará unos 1,9 GB.',
    ]);
  });

  it('sin propuesta, dice cuánto haría falta', () => {
    const lines = describeLimit(limit({ level: 'poor', neededBytes: 3.5 * GB }), false);
    expect(lines.at(-1)).toBe('Para que solo se note algo haría falta un máximo de al menos 3,5 GB.');
  });
});

describe('describeProposal', () => {
  it('dice la resolución, el nivel y el peso', () => {
    const proposal = option({ width: 1920, height: 1080, level: 'some', estimatedBytes: 1.5 * GB });
    expect(describeProposal(proposal)).toBe('Con 1920×1080: se nota algo. Pesaría unos 1,5 GB.');
  });
});

describe('confirmationMessage', () => {
  it('pregunta si se quiere continuar', () => {
    const message = confirmationMessage(limit({ level: 'poor' }));
    expect(message).toContain('Se verá bastante peor.');
    expect(message.endsWith('¿Quieres continuar?')).toBe(true);
  });
});
