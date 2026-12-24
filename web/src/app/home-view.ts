import { disclosureGroup } from '../components/disclosure';
import { element } from '../util/element';
import { field } from '../components/field';
import { createLibraryLink } from '../components/library-link';
import { createInstallButton } from '../components/install-button';
import { createVersionLine } from '../components/version-line';
import type { InstallPrompt } from '../services/install-prompt';
import type { SponsorStore } from '../services/sponsor-store';
import { followHash, LIVE_NEW_HASH } from '../routes/routes';

/** Portada de la web: anotar en directo o seguir un partido. */
export function createHomeView(sponsors: SponsorStore, install: InstallPrompt | null): HTMLElement {
  const code = element('input', { name: 'code', autocomplete: 'off', autocapitalize: 'characters' });
  const follow = element(
    'form',
    { className: 'form' },
    field('Código del partido', code),
    element('button', { className: 'button button--filled' }, 'Seguir'),
  );
  follow.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = code.value.trim().toUpperCase();
    if (value) location.hash = followHash(value);
  });

  const disclosure = disclosureGroup();

  return element(
    'div',
    { className: 'home-view' },
    element(
      'div',
      { className: 'menu home' },
      element('a', { className: 'button button--filled', href: LIVE_NEW_HASH }, 'Anotar un partido en directo'),
      ...disclosure('Seguir un partido', [follow]).nodes,
      createLibraryLink(sponsors),
    ),
    element('div', { className: 'home-footer' }, createVersionLine(null), ...(install ? [createInstallButton(install)] : [])),
  );
}
