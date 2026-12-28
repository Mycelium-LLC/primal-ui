import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_FORMS } from '../forms';
import { PrimalPreferences } from '../preferences';
import { primalEnglish, primalHebrew } from '../words';

@Component({
  imports: [PRIMAL_FORMS],
  template: `
    <primal-field label="City">
      <primal-autocomplete [options]="['Haifa', 'Jaffa']" [strict]="true"><input primalControl name="city" /></primal-autocomplete>
    </primal-field>
    <primal-field label="Photo">
      <primal-file-drop><input primalControl type="file" accept="image/*" /></primal-file-drop>
    </primal-field>
  `,
})
class Trip {
  readonly prefs = inject(PrimalPreferences);
}

/** jsdom has no DataTransfer: the one thing the file field needs of it is a list to hand back to the input. */
class Transfer {
  readonly files: File[] = [];
  readonly items = { add: (f: File) => this.files.push(f) };
}

describe('A message that is showing when the language changes', () => {
  beforeEach(() => vi.stubGlobal('DataTransfer', Transfer));
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.inject(PrimalPreferences).speak(primalEnglish);
    // Written to the page now: every test shares it, and one that runs next would find it right to left.
    TestBed.tick();
    ['dir', 'lang'].forEach((name) => document.documentElement.removeAttribute(name));
  });

  const settle = async (fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('changes with it, in a strict autocomplete and in a file field', async () => {
    const fixture = TestBed.createComponent(Trip);
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;

    const city = root.querySelector<HTMLInputElement>('input[name=city]')!;
    city.value = 'Nowhere';
    city.dispatchEvent(new Event('input', { bubbles: true }));
    city.dispatchEvent(new Event('blur'));

    const photo = root.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(photo, 'files', { value: [new File(['x'], 'notes.txt', { type: 'text/plain' })], writable: true });
    photo.dispatchEvent(new Event('change', { bubbles: true }));
    await settle(fixture);
    expect(root.textContent).toContain('Choose one of the options in the list.');
    expect(root.textContent).toContain("“notes.txt” isn't a kind of file");

    fixture.componentInstance.prefs.speak(primalHebrew);
    await settle(fixture);
    expect(root.textContent).toContain(primalHebrew.words.chooseFromList);
    expect(root.textContent).toContain(primalHebrew.words.refusedFiles(['notes.txt']));
    expect(root.textContent).not.toContain('Choose one of the options in the list.');
  });
});
