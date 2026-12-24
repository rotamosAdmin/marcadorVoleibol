import { element } from '../util/element';
import { createLiveThemeToggle } from '../components/live-theme-toggle';
import { matchStatsScreen } from '../components/match-stats-screen';
import { normalizeReadCode } from '../domain/live-cloud';
import { isGone, type LiveTeam, type ScoredMatch } from '../domain/live-match';
import { matchShare, matchTitle } from '../domain/match-share';
import type { PerTeam } from '../domain/project';
import { LiveCloudClient } from '../services/live-cloud-client';
import { preloadShareAssets } from '../services/share-files';
import type { LiveThemeStorage } from '../storage/live-theme';
import type { LiveMatchRepository } from '../storage/repositories';
import { followHash, HOME_HASH, liveHash } from '../routes/routes';
import { openShareMenu } from './share-menu';

interface StatsSource extends ScoredMatch {
  readonly teams: PerTeam<LiveTeam>;
}

/** Estadísticas del partido anotado en este dispositivo: salen de su registro, sin conexión. */
export function createLiveStatsView(
  live: LiveMatchRepository,
  theme: LiveThemeStorage,
  matchId: string,
  signal: AbortSignal,
): HTMLElement {
  const root = element('div', { className: 'stats-page' }, loading());
  // En claro salvo que se haya elegido oscuro, como al anotar y al seguir.
  createLiveThemeToggle(theme, signal);
  live.get(matchId).then(
    (match) => {
      if (signal.aborted) return;
      root.replaceChildren(
        // Del «Histórico», su enlace ya no funciona: no se ofrece (D3 de `historico-en-el-movil`).
        match ? screen(match, isGone(match) ? null : match.cloud.code, liveHash(matchId), signal, !isGone(match)) : message('Este partido no está guardado en este dispositivo.'),
      );
    },
    (error) => {
      console.error('No se ha podido abrir el partido', error);
      if (signal.aborted) return;
      root.replaceChildren(message('No se ha podido leer el partido guardado en este dispositivo.'));
    },
  );
  return root;
}

/** Estadísticas de un partido seguido por su código: se lee su registro una sola vez (D4). */
export function createFollowStatsView(
  theme: LiveThemeStorage,
  rawCode: string,
  signal: AbortSignal,
  cloud: LiveCloudClient = new LiveCloudClient(),
): HTMLElement {
  const code = normalizeReadCode(rawCode);
  const root = element('div', { className: 'stats-page' });
  createLiveThemeToggle(theme, signal);
  if (!code) {
    root.append(message('El código no es válido. Tiene 6 letras y números, por ejemplo K7M4QX.'));
    return root;
  }

  const load = async () => {
    root.replaceChildren(loading());
    const result = await cloud.readLog(code);
    if (signal.aborted) return;
    switch (result.kind) {
      case 'record':
        root.replaceChildren(screen(result.record.match, code, followHash(code), signal));
        return;
      case 'missing':
        root.replaceChildren(message('Este partido ya no está disponible.'));
        return;
      case 'offline':
      case 'unavailable': {
        const retry = element('button', { type: 'button', className: 'button button--filled' }, 'Reintentar');
        retry.addEventListener('click', () => void load());
        root.replaceChildren(
          message(
            result.kind === 'offline'
              ? 'No tienes conexión. Las estadísticas se cargarán cuando vuelva la red.'
              : 'No se pueden cargar las estadísticas ahora.',
            followHash(code),
            retry,
          ),
        );
      }
    }
  };
  void load();
  return root;
}

function screen(match: StatsSource, code: string | null, backHref: string, signal: AbortSignal, history = true): HTMLElement {
  const share = matchShare(match);
  document.title = matchTitle(match.teams);
  void preloadShareAssets();
  const onShare = () => openShareMenu({ teams: match.teams, source: async () => share, code, signal, draw: share.draw, history });
  return matchStatsScreen(share, backHref, onShare);
}

function loading(): HTMLElement {
  return element('p', { className: 'stats-note', role: 'status' }, 'Cargando las estadísticas…');
}

function message(text: string, backHref: string = HOME_HASH, ...extra: HTMLElement[]): HTMLElement {
  return element(
    'div',
    { className: 'live-message', role: 'alert' },
    element('p', {}, text),
    ...extra,
    element('a', { className: 'button button--plain', href: backHref }, backHref === HOME_HASH ? 'Volver al inicio' : 'Volver'),
  );
}
