import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PrimalFileDrop } from './forms/file-drop';
import { PrimalControl } from './forms/control';
import { PrimalField } from './forms/field';
import { PrimalPagination } from './navigation/pagination';
import { PrimalPreferences } from './preferences';
import { primalEnglish, primalHebrew } from './words';

@Component({
  imports: [PrimalControl, PrimalField, PrimalPagination],
  template: `
    <primal-field label="Why not?"><input primalControl required /></primal-field>
    <primal-field label="By when"><input primalControl type="date" min="2026-12-25" value="2026-01-02" /></primal-field>
    <primal-field label="Note"><input primalControl /></primal-field>
    <primal-pagination [pages]="3" next="Older Posts" />
  `,
})
class Page {
  readonly preferences = inject(PrimalPreferences);
}

describe('the words Primal says itself', () => {
  const root = document.documentElement;
  afterEach(() => ['dir', 'lang', 'data-theme'].forEach((a) => root.removeAttribute(a)));

  const render = async () => {
    const page = TestBed.createComponent(Page);
    await page.whenStable();
    const el: HTMLElement = page.nativeElement;
    el.querySelectorAll('input').forEach((i) => i.dispatchEvent(new Event('blur')));
    await page.whenStable();
    return { page, el, messages: () => [...el.querySelectorAll('.pr-field-message')].map((m) => m.textContent!.trim()) };
  };

  it('words a question and a date limit as a person would', async () => {
    const { messages } = await render();
    expect(messages()[0]).toContain('Answer this question.');
    expect(messages()[1]).toContain('Choose December 25, 2026 or later.');
  });

  it('speaks Hebrew everywhere at once, and keeps the words you gave', async () => {
    const { page, el, messages } = await render();
    page.componentInstance.preferences.speak(primalHebrew);
    el.querySelectorAll('input').forEach((i) => i.dispatchEvent(new Event('input')));
    await page.whenStable();
    expect(root.dir).toBe('rtl');
    expect(root.lang).toBe('he');
    expect(el.querySelector('.pr-optional')!.textContent).toBe('לא חובה');
    expect(messages()[0]).toContain('צריך לענות על השאלה.');
    expect(el.querySelector('.pr-pagination, primal-pagination')!.textContent).toContain('העמוד הקודם');
    expect(el.textContent).toContain('Older Posts');
    expect(el.textContent).not.toMatch(/Optional|Previous|Error/);
  });

  it('has every word in both languages', () => {
    expect(Object.keys(primalHebrew.words).sort()).toEqual(Object.keys(primalEnglish.words).sort());
  });

  it('keeps the direction and theme the page starts with', async () => {
    root.setAttribute('dir', 'rtl');
    root.setAttribute('data-theme', 'dark');
    const { page } = await render();
    expect(page.componentInstance.preferences.direction()).toBe('rtl');
    expect(root.getAttribute('dir')).toBe('rtl');
    expect(root.getAttribute('data-theme')).toBe('dark');
  });
});
