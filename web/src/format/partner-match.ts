// Validación de lo que envía la aplicación de un club para crear un partido (`integrar-con-rotamos`, D1).
import { isCloudId } from '../domain/live-cloud';
import type { PartnerMatchRequest, PartnerTeam } from '../domain/partner-match';
import { MAX_NAME_LENGTH } from '../domain/presentation';
import type { BestOf, Color } from '../domain/project';
import { color, flag, invalid, object, oneOf, optional, perTeam, string, withoutMissing } from './parsers';

const fields = withoutMissing(
  object<PartnerMatchRequest>({
    id: string(isCloudId),
    teams: perTeam(
      withoutMissing(
        object<PartnerTeam>({
          name: string((value) => value.trim() !== '' && value.length <= MAX_NAME_LENGTH),
          color: optional<Color | undefined>(color, undefined),
          // Un escudo mal escrito no impide anotar: se descarta (D1 de `escudos-desde-rotamos`).
          logoUrl: (value) => (typeof value === 'string' ? value : undefined),
        }),
      ),
    ),
    bestOf: oneOf<BestOf>(3, 5, 'friendly'),
    playAllSets: optional<boolean | undefined>(flag, undefined),
  }),
);

/** Lanza un `PackageError` si no es válido. «Jugar todos los sets» no existe en un amistoso. */
export function parsePartnerMatch(value: unknown): PartnerMatchRequest {
  const request = fields(value, 'partido');
  if (request.playAllSets && request.bestOf === 'friendly') throw invalid('partido → playAllSets');
  return request;
}
