import type { Route } from '../routes/routes';
import { element } from '../util/element';

/** En la pantalla de anotar no aparece: espera a que se salga de ella (D3 de `web-sin-conexion`). */
export function updateNoticeAllowed(route: Route): boolean {
  return route.kind !== 'live';
}

/**
 * Aviso «Hay una versión nueva» con «Actualizar». Empieza oculto; `offer` lo prepara y `follow` lo
 * muestra o lo esconde según la pantalla.
 */
export function createUpdateNotice() {
  const button = element('button', { type: 'button', className: 'button button--filled' }, 'Actualizar');
  const notice = element(
    'div',
    { className: 'update-notice', role: 'status', hidden: true },
    element('span', {}, 'Hay una versión nueva'),
    button,
  );
  let apply: (() => void) | null = null;
  let allowed = false;
  const render = () => {
    notice.hidden = !apply || !allowed;
  };
  button.addEventListener('click', () => {
    button.disabled = true;
    apply?.();
  });
  return {
    element: notice,
    offer(onApply: () => void) {
      apply = onApply;
      render();
    },
    follow(route: Route) {
      allowed = updateNoticeAllowed(route);
      render();
    },
  };
}
