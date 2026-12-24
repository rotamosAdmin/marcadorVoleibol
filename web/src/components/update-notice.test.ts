// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { parseHash } from '../routes/routes';
import { createUpdateNotice } from './update-notice';

describe('createUpdateNotice', () => {
  it('no aparece hasta que hay una versión nueva', () => {
    const notice = createUpdateNotice();
    notice.follow(parseHash('#/'));
    expect(notice.element.hidden).toBe(true);
    notice.offer(vi.fn());
    expect(notice.element.hidden).toBe(false);
    expect(notice.element.textContent).toContain('Hay una versión nueva');
  });

  it('en la pantalla de anotar espera a que se salga de ella', () => {
    const notice = createUpdateNotice();
    notice.follow(parseHash('#/anotar/abc'));
    notice.offer(vi.fn());
    expect(notice.element.hidden).toBe(true);
    notice.follow(parseHash('#/anotar/abc/estadisticas'));
    expect(notice.element.hidden).toBe(false);
    notice.follow(parseHash('#/anotar/abc?k=x'));
    expect(notice.element.hidden).toBe(true);
    notice.follow(parseHash('#/anotar'));
    expect(notice.element.hidden).toBe(false);
  });

  it('«Actualizar» activa la versión nueva una vez', () => {
    const notice = createUpdateNotice();
    const apply = vi.fn();
    notice.follow(parseHash('#/'));
    notice.offer(apply);
    const button = notice.element.querySelector('button')!;
    expect(button.textContent).toBe('Actualizar');
    button.click();
    button.click();
    expect(apply).toHaveBeenCalledOnce();
  });
});
