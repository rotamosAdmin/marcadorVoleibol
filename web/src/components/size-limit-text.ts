// Lo que dice la pantalla «Vídeo» sobre el peso máximo, en palabras llanas (D9). Los números los calcula
// Python; aquí solo se dicen. Función pura.
import { formatSize } from '../domain/size-limit';
import type { LimitMode } from '../domain/video-quality';
import type { LossLevel, SizeLimitEstimate, SizeLimitOption } from '../services/desktop';

export const MODE_LABELS: Record<LimitMode, string> = { fast: 'Rápido', slow: 'Lento' };

const LEVELS: Record<LossLevel, string> = {
  good: 'sin pérdida apreciable',
  some: 'se nota algo',
  poor: 'se verá bastante peor',
};

function sentence(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** Cómo quedará con la resolución del vídeo o, si se ha aceptado, con la propuesta. */
export function describeLimit(limit: SizeLimitEstimate, lowered: boolean): string[] {
  const option = lowered && limit.proposal ? limit.proposal : limit;
  const lines: string[] = [];
  if (lowered && limit.proposal) {
    lines.push(`Se generará con ${size(limit.proposal)}, en vez de ${size(limit)}.`);
  }
  const weight = `pesará unos ${formatSize(option.estimatedBytes)}`;
  lines.push(
    limit.unneeded
      ? `${sentence(LEVELS[option.level])} Con ese máximo sobra: ${weight}, sin llegar a él.`
      : `${sentence(LEVELS[option.level])} ${sentence(weight)}`,
  );
  if (limit.approximate) {
    lines.push('Es aproximado: no se sabe cuánto ocupa el audio de este vídeo.');
  }
  if (option.level === 'poor' && !limit.proposal && limit.neededBytes !== null) {
    lines.push(`Para que solo se note algo haría falta un máximo de al menos ${formatSize(limit.neededBytes)}.`);
  }
  return lines;
}

/** La resolución menor que se propone y cómo quedaría. */
export function describeProposal(proposal: SizeLimitOption): string {
  return `Con ${size(proposal)}: ${LEVELS[proposal.level]}. Pesaría unos ${formatSize(proposal.estimatedBytes)}.`;
}

/** Lo que se pregunta antes de generar si se verá bastante peor. */
export function confirmationMessage(limit: SizeLimitEstimate): string {
  return `${describeLimit(limit, false).join(' ')}\n\n¿Quieres continuar?`;
}

function size({ width, height }: Pick<SizeLimitOption, 'width' | 'height'>): string {
  return `${width}×${height}`;
}
