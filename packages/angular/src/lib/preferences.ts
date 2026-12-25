import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { primalEnglish, PrimalLanguage } from './words';

export type PrimalTheme = 'system' | 'light' | 'dark';
export type PrimalDirection = 'ltr' | 'rtl';

const startTheme = (root: HTMLElement): PrimalTheme => {
  const theme = root.getAttribute('data-theme');
  return theme === 'light' || theme === 'dark' ? theme : 'system';
};

/**
 * The page-wide settings Primal's tokens respond to: the colour scheme (data-theme on the
 * document element; 'system' removes it, so the operating system's preference applies) and the
 * text direction (dir). The same attributes on any element force a region.
 *
 * It also holds the language Primal's own words are in ("Optional", "Close Dialog", a field's
 * messages): English until you call speak(). Your own text stays yours to translate.
 *
 *   inject(PrimalPreferences).speak(primalHebrew);   // the words, lang="he" and dir="rtl"
 */
@Injectable({ providedIn: 'root' })
export class PrimalPreferences {
  private readonly root = inject(DOCUMENT).documentElement;

  // Both start from what the page already says, so an app that sets dir="rtl" in its HTML keeps it.
  readonly theme = signal<PrimalTheme>(startTheme(this.root));
  readonly direction = signal<PrimalDirection>(this.root.getAttribute('dir') === 'rtl' ? 'rtl' : 'ltr');
  /** Moving to a new page scrolls to its top (with providePrimalRouteScroll). On by default. */
  readonly scrollToTop = signal(true);

  /** The language Primal's parts speak. Change it with speak(). */
  readonly language = signal<PrimalLanguage>(primalEnglish);
  readonly words = computed(() => this.language().words);

  private readonly systemDark = signal(false);
  /** The theme that applies now: 'system' resolved to light or dark by the operating system, kept up to date. */
  readonly resolvedTheme = computed<'light' | 'dark'>(() => (this.theme() === 'system' ? (this.systemDark() ? 'dark' : 'light') : this.theme() === 'dark' ? 'dark' : 'light'));

  constructor() {
    const query = this.root.ownerDocument.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
    if (query) {
      this.systemDark.set(query.matches);
      query.addEventListener('change', (e) => this.systemDark.set(e.matches));
    }
    effect(() => this.write('data-theme', this.theme() === 'system' ? null : this.theme()));
    effect(() => {
      const direction = this.direction();
      if (direction === 'rtl' || this.root.hasAttribute('dir')) this.write('dir', direction);
    });
  }

  /** Speaks a language: Primal's words and messages, the page's lang, and its direction. Any time, on any page. */
  speak(language: PrimalLanguage): void {
    this.language.set(language);
    this.direction.set(language.direction);
    this.write('lang', language.code);
  }

  private write(name: string, value: string | null): void {
    if (value === null) this.root.removeAttribute(name);
    else this.root.setAttribute(name, value);
  }
}
