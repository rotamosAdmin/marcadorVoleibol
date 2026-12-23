import { element } from '../util/element';

let panels = 0;

/**
 * Botones que despliegan su contenido justo debajo, como mucho uno a la vez. El contenido se crea
 * una sola vez: al plegarlo no se pierde lo escrito ni lo que esté en curso. `tone` es la clase con
 * el color que comparten el botón y su panel.
 */
export function disclosureGroup() {
  const items: { button: HTMLButtonElement; panel: HTMLElement }[] = [];

  const show = (open: HTMLButtonElement | null) => {
    for (const { button, panel } of items) {
      button.ariaExpanded = String(button === open);
      panel.hidden = button !== open;
    }
  };

  return (label: string | (Node | string)[], content: HTMLElement[], tone = '') => {
    const panel = element('div', { id: `panel-${++panels}`, className: `panel ${tone}`.trim(), hidden: true }, ...content);
    const button = element('button', { type: 'button', className: tone, ariaExpanded: 'false' }, ...[label].flat());
    button.setAttribute('aria-controls', panel.id);
    button.addEventListener('click', () => show(panel.hidden ? button : null));
    items.push({ button, panel });
    return { nodes: [button, panel], open: () => show(button) };
  };
}
