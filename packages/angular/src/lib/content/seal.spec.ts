import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_CONTENT } from '../content';
import { PrimalPreferences } from '../preferences';
import { primalHebrew } from '../words';
import { PrimalSealed } from './seal';

@Component({ imports: [PRIMAL_CONTENT], template: `<primal-seal [sealed]="sealed()" />` })
class Host {
  readonly preferences = inject(PrimalPreferences);
  readonly sealed = signal<PrimalSealed | null | undefined>(null);
}

describe('PrimalSeal', () => {
  const start = async (sealed: PrimalSealed | null | undefined) => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.sealed.set(sealed);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();
    return { fixture, host: fixture.componentInstance, seal: (fixture.nativeElement as HTMLElement).querySelector('primal-seal') as HTMLElement };
  };
  afterEach(() => {
    document.body.replaceChildren();
    // Hebrew turned the page around, and other tests share it.
    for (const name of ['dir', 'lang']) document.documentElement.removeAttribute(name);
  });

  it('shows nothing at all until it is sealed, then lands and is announced', async () => {
    const { fixture, host, seal } = await start(null);
    expect(seal.children).toHaveLength(0);
    expect(seal.className).toBe('');
    host.sealed.set({ at: '2026-11-03T09:14:00', reference: '7F3A 91C2' });
    await fixture.whenStable();
    expect(seal.textContent).toContain('Sealed');
    expect(seal.textContent).toContain('Closed to changes since Nov 3, 2026');
    expect(seal.textContent).toContain('7F3A 91C2');
    expect(seal.hasAttribute('data-new')).toBe(true);
    await new Promise((r) => setTimeout(r, 80));
    expect([...document.querySelectorAll('[aria-live]')].map((e) => e.textContent).join()).toContain('Sealed. Closed to changes since Nov 3, 2026');
  });

  it('stands still when it was sealed before, with the whole date, also today', async () => {
    const now = new Date();
    const { seal } = await start({ at: now });
    expect(seal.hasAttribute('data-new')).toBe(false);
    expect(seal.textContent).toContain(String(now.getFullYear()));
  });

  it('goes at once when the data says that it is not sealed, and warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { fixture, host, seal } = await start({ at: Date.now() });
    host.sealed.set(null);
    await fixture.whenStable();
    expect(seal.children).toHaveLength(0);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('speaks Hebrew', async () => {
    const { fixture, host, seal } = await start({ at: '2026-11-03T09:14:00' });
    host.preferences.speak(primalHebrew);
    await fixture.whenStable();
    expect(seal.textContent).toContain('חתום וסגור');
  });
});
