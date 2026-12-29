import { Signal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PrimalMark, PrimalSignatureLine } from './signature';
import { Signing, SigningPage, Signings } from '../../../../contracts/examples/signature';

const FIRST = 'The client pays within 45 days.';
const SECOND = 'The client pays within 14 days.';
const agreement = (words: string, version: number): Signing => ({
  id: 'a1', title: 'Website agreement', version, paragraphs: [words], mine: 'ada', sealed: null,
  lines: [{ id: 'ada', version, document: 'Website agreement', statement: 'I agree to this agreement as written above.', signer: 'Ada Shapiro', signed: null }],
});

/** The page to copy, with a server that does what its comments ask, and an app that loads its data in one of the ways apps do. */
class App extends Signings {
  server = agreement(FIRST, 1);
  readonly page = signal<Signing | null | undefined>(this.server);
  /** The words each signature was recorded for. */
  readonly recorded: string[] = [];
  /** What of the answer the app puts in its data before handing it back. */
  keeps: 'nothing' | 'the line' | 'everything' = 'everything';
  signing(): Signal<Signing | null | undefined> {
    return this.page;
  }
  async sign(_: string, mark: PrimalMark, seen: PrimalSignatureLine): Promise<Signing> {
    await new Promise((r) => setTimeout(r, 10));
    const now = this.server;
    if (seen.version === now.version && !now.lines[0].signed) {
      this.recorded.push(now.paragraphs[0]);
      this.server = { ...now, lines: [{ ...now.lines[0], signed: { mark, at: 1 } }] };
    }
    const answer = this.server;
    if (this.keeps === 'everything') this.page.set(answer);
    if (this.keeps === 'the line') this.page.update((page) => ({ ...page!, lines: answer.lines }));
    return answer;
  }
}

describe('The page to copy for signing', () => {
  // jsdom has no popovers, and the reasons beside the buttons are. Put back afterwards: other tests share the page.
  const proto = HTMLElement.prototype;
  const names = ['showPopover', 'hidePopover', 'matches'];
  const before = names.map((name) => Object.getOwnPropertyDescriptor(proto, name));
  beforeAll(() => {
    const native = Element.prototype.matches;
    const open = new WeakSet<Element>();
    Object.assign(proto, {
      showPopover(this: Element) { open.add(this); },
      hidePopover(this: Element) { open.delete(this); },
      matches(this: Element, s: string) { return s === ':popover-open' ? open.has(this) : native.call(this, s); },
    });
  });
  afterAll(() => names.forEach((name, i) => (before[i] ? Object.defineProperty(proto, name, before[i]) : Reflect.deleteProperty(proto, name))));
  afterEach(() => document.body.replaceChildren());

  for (const keeps of ['nothing', 'the line', 'everything'] as const) {
    for (const again of [false, true]) {
      it(`records no signature to words that weren't on the page: loaded ${again ? 'again and again' : 'once'}, keeping ${keeps} of the answer`, async () => {
        const app = new App();
        app.keeps = keeps;
        TestBed.configureTestingModule({ providers: [{ provide: Signings, useValue: app }] });
        const fixture = TestBed.createComponent(SigningPage);
        fixture.componentRef.setInput('id', 'a1');
        document.body.append(fixture.nativeElement);
        fixture.autoDetectChanges();
        const page = fixture.nativeElement as HTMLElement;
        const settle = async (ms = 0) => {
          await new Promise((r) => setTimeout(r, ms));
          await fixture.whenStable();
        };
        await settle();
        const button = (name: string) => [...page.querySelectorAll('button')].find((b) => b.textContent!.trim() === name)!;
        button('Type Name Instead').click();
        await settle();
        const field = page.querySelector<HTMLTextAreaElement>('.pr-signature-field textarea, input')!;
        field.value = 'Ada Shapiro';
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await settle();

        /** What was on the page at each press that the server took. */
        const read: string[] = [];
        const press = async () => {
          const before = app.recorded.length;
          const words = page.textContent!.includes(SECOND) ? SECOND : FIRST;
          button('Sign “Website agreement”')?.click();
          await settle(40);
          if (app.recorded.length > before) read.push(words);
        };
        // The words change on the server, and the page hasn't heard.
        app.server = agreement(SECOND, 2);
        await press();
        expect(app.recorded).toEqual([]);
        for (let i = 0; i < 3; i++) {
          await settle(550);
          await press();
        }
        expect(app.recorded).toEqual(read);
        if (keeps !== 'everything') expect(page.textContent).toContain("The new words aren't on this page yet");
        if (again) app.page.set(app.server);
        await settle(1050);
        await press();
        expect(app.recorded).toEqual(read);
        // And it is never stuck once the words are there.
        expect(read).toEqual(again || keeps === 'everything' ? [SECOND] : []);
      });
    }
  }
});
