import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_CELLS } from '../cells';
import { PrimalPreferences } from '../preferences';
import { primalHebrew } from '../words';
import { PrimalTerm, PrimalTermCheck } from './open-term';

const START: PrimalTerm = { id: 'pay', version: 2, name: 'Payment time', clause: 'Paid within … of receiving it.', value: '45 days', was: '30 days', side: 'client', by: 'Dana', at: Date.now(), agreed: null };

/** The server both sides answer to: it takes an answer only to the version it has. */
class Server {
  now = START;
  /** Every version there ever was. */
  readonly past: PrimalTerm[] = [START];
  /** The words each accepted answer had on screen. */
  readonly accepted: PrimalTerm[] = [];
  private put(change: Partial<PrimalTerm>): PrimalTerm {
    this.now = { ...this.now, ...change, version: this.now.version + 1 };
    this.past.push(this.now);
    return this.now;
  }
  accept(side: string, seen: PrimalTerm): PrimalTerm {
    if (seen.version !== this.now.version || this.now.side === side || this.now.agreed) return this.now;
    this.accepted.push(seen);
    return this.put({ agreed: { by: side === 'client' ? 'Dana' : 'Ada', at: Date.now() } });
  }
  suggest(side: string, value: string, seen: PrimalTerm): PrimalTerm {
    if (seen.version !== this.now.version) return this.now;
    return this.put({ value, was: this.now.value, side, by: side === 'client' ? 'Dana' : 'Ada', at: Date.now(), agreed: null });
  }
  reword(clause: string): PrimalTerm {
    return this.put({ clause, agreed: null });
  }
}

@Component({
  imports: [PRIMAL_CELLS],
  template: `<p>Paid within <primal-open-term [term]="term()" [side]="side()" other="Dana" [check]="check()" [accept]="accept" [suggest]="suggest" (termChange)="took($event)" /> of receiving it.</p>`,
})
class Host {
  readonly preferences = inject(PrimalPreferences);
  readonly term = signal<PrimalTerm>(START);
  readonly side = signal<string | null>('studio');
  readonly check = signal<((typed: string) => PrimalTermCheck) | undefined>(undefined);
  readonly server = new Server();
  keep = true;
  sent: [string | null, PrimalTerm][] = [];
  /** What happens to an answer on its way: by default it takes a moment. */
  way: (at: () => PrimalTerm) => Promise<PrimalTerm> = async (at) => {
    await new Promise((r) => setTimeout(r, 20));
    return at();
  };
  took(term: PrimalTerm) {
    if (this.keep) this.term.set(term);
  }
  readonly accept = (seen: PrimalTerm) => (this.sent.push([null, seen]), this.way(() => this.server.accept('studio', seen)));
  readonly suggest = (value: string, seen: PrimalTerm) => (this.sent.push([value, seen]), this.way(() => this.server.suggest('studio', value, seen)));
}

describe('PrimalOpenTerm', () => {
  // jsdom has no popovers, and takes no focus in one it thinks is closed.
  beforeAll(() => {
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    if (proto['showPopover']) return;
    const native = proto['matches'] as (s: string) => boolean;
    const open = new WeakSet<HTMLElement>();
    const toggle = (el: HTMLElement, newState: string) => {
      const event = new Event('toggle');
      Object.assign(event, { newState });
      el.dispatchEvent(event);
    };
    proto['showPopover'] = function (this: HTMLElement) { open.add(this); this.style.display = 'grid'; toggle(this, 'open'); };
    proto['hidePopover'] = function (this: HTMLElement) { open.delete(this); this.style.display = ''; toggle(this, 'closed'); };
    proto['matches'] = function (this: HTMLElement, s: string) { return s === ':popover-open' ? open.has(this) : native.call(this, s); };
  });

  const start = async (set?: (host: Host) => void) => {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    set?.(host);
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    // As in an app: focus moves after the render that puts its target there.
    fixture.autoDetectChanges();
    const settle = async (ms = 0) => {
      await new Promise((r) => setTimeout(r, ms));
      await fixture.whenStable();
    };
    await settle();
    const part = root.querySelector('primal-open-term') as HTMLElement;
    const turn = () => part.querySelector('.pr-open-term-turn') as HTMLButtonElement;
    const sentence = () => part.querySelector('.pr-open-term-value')!.textContent!.replace(/\s+/g, ' ').trim();
    const stand = () => part.querySelector('.pr-open-term-stand')?.textContent ?? '';
    const answers = () => [...part.querySelectorAll('.pr-open-term-actions button')].map((b) => b.textContent!.trim());
    const press = (name: string) => {
      const b = [...part.querySelectorAll<HTMLButtonElement>('.pr-open-term-actions button')].find((x) => x.textContent!.trim() === name)!;
      b.focus();
      b.click();
    };
    const open = async () => { turn().click(); await settle(); };
    const type = (words: string) => {
      const box = part.querySelector('textarea')!;
      box.value = words;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    };
    return { fixture, host, root, part, turn, sentence, stand, answers, press, open, type, settle };
  };
  afterEach(() => document.body.replaceChildren());

  it('says in its sentence what is suggested, what it was, and whose turn it is', async () => {
    const { part, turn, sentence } = await start();
    expect(sentence()).toBe('Before: 30 days Suggested: 45 days');
    expect(turn().textContent!.trim()).toBe('Your turn: Payment time');
    expect(part.dataset['state']).toBe('yours');
    // Nothing but words that may stand in a paragraph, until it is opened.
    expect(part.querySelector('p, div, dl, textarea')).toBeNull();
  });

  it('accepts exactly what was on screen, and focus lands on the record', async () => {
    const { host, part, open, press, answers, stand, sentence, settle } = await start();
    await open();
    expect(document.activeElement).toBe(part.querySelector('.pr-open-term-stand'));
    expect(answers()).toEqual(['Accept “45 days”', 'Suggest Something Else']);
    press('Accept “45 days”');
    await settle(500);
    expect(host.sent).toEqual([[null, START]]);
    expect(part.dataset['state']).toBe('agreed');
    expect(sentence()).toBe('45 days');
    expect(stand()).toContain('Accepted by Ada');
    expect(stand()).toContain('Suggested by Dana');
    expect(answers()).toEqual([]);
    expect(document.activeElement).toBe(part.querySelector('.pr-open-term-stand'));
    expect(host.term().agreed?.by).toBe('Ada');
  });

  it('suggests the exact words the button shows, and waits', async () => {
    const { host, part, open, press, answers, type, stand, sentence, settle, turn } = await start((h) =>
      h.check.set((typed) => (/^\d+$/.test(typed) ? { value: `${typed} days` } : { problem: 'Write a number of days.' })),
    );
    await open();
    press('Suggest Something Else');
    await settle();
    expect(document.activeElement).toBe(part.querySelector('textarea'));
    type('soon');
    await settle();
    expect(answers()[0]).toBe('Send Suggestion');
    press('Send Suggestion');
    await settle();
    expect(part.textContent).toContain('Write a number of days.');
    type('45');
    press('Send Suggestion');
    await settle();
    expect(part.textContent).toContain('This is what is suggested already');
    type('  60 ');
    await settle();
    expect(answers()[0]).toBe('Suggest “60 days”');
    press('Suggest “60 days”');
    await settle(60);
    expect(host.sent.map(([value]) => value)).toEqual(['60 days']);
    expect(sentence()).toBe('Before: 45 days Suggested: 60 days');
    expect(turn().textContent).toContain('Waiting');
    expect(stand()).toContain('Waiting for an answer from Dana');
    expect(answers()).toEqual(['Change Suggestion']);
    expect(part.textContent).not.toContain('This has changed');
    // What was typed has done its work: changing it starts from what stands.
    press('Change Suggestion');
    await settle();
    expect(part.querySelector('textarea')!.value).toBe('60 days');
  });

  it('sends with Enter, goes back with Escape, and keeps what was typed', async () => {
    const { host, part, open, press, type, settle } = await start();
    await open();
    press('Suggest Something Else');
    await settle();
    type('60  days\n');
    const box = () => part.querySelector('textarea')!;
    const key = (name: string, more = {}) => box().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more }));
    key('Escape');
    await settle();
    expect(part.querySelector('textarea')).toBeNull();
    press('Suggest Something Else');
    await settle();
    expect(box().value).toBe('60  days\n');
    key('Enter', { isComposing: true });
    expect(host.sent).toEqual([]);
    await settle(1000);
    key('Enter');
    await settle(60);
    expect(host.sent.map(([value]) => value)).toEqual(['60 days']);
  });

  it('never sends or loses kept words with the second Enter or space of the press that opened the field', async () => {
    const { host, part, open, turn, press, type, settle } = await start();
    const box = () => part.querySelector('textarea')!;
    /** Whether the browser may do with the key what it does. In a browser both clocks are one; jsdom's events have their own. */
    const key = (name: string) => {
      const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'timeStamp', { value: performance.now() });
      return box().dispatchEvent(event);
    };
    await open();
    press('Suggest Something Else');
    await settle();
    // Someone who types is there: Enter is theirs at once, and here it says what is wrong.
    type('');
    key('Enter');
    await settle();
    expect(box().getAttribute('aria-invalid')).toBe('true');
    type('60 days');
    key('Escape');
    await settle();
    press('Suggest Something Else');
    await settle();
    key('Enter');
    expect(key(' ')).toBe(false);
    await settle(60);
    expect(host.sent).toEqual([]);
    // Closed while writing, it opens on the field again.
    await settle(1000);
    turn().click();
    await settle();
    turn().click();
    await settle();
    expect(document.activeElement).toBe(box());
    key('Enter');
    await settle(60);
    expect(host.sent).toEqual([]);
    expect(box().value).toBe('60 days');
    type('61 days');
    key('Enter');
    await settle(60);
    expect(host.sent.map(([value]) => value)).toEqual(['61 days']);
  });

  it('holds the second press of a double click on the button that opened the field, until something is typed', async () => {
    const { host, part, open, press, type, settle } = await start();
    await open();
    press('Suggest Something Else');
    await settle();
    type('60 days');
    part.querySelector('textarea')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    // The box lies over what is pressed, as in a short window.
    (part.querySelector('.pr-open-term-layer') as HTMLElement).getBoundingClientRect = () => new DOMRect(-1, -1, 400, 400);
    /** A pointer's press, on the browser's one clock. */
    const click = (selector: string) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
      Object.defineProperty(event, 'timeStamp', { value: performance.now() });
      part.querySelector(selector)!.dispatchEvent(event);
    };
    click('.pr-open-term-other');
    await settle();
    expect(part.querySelector('[data-settling]')).not.toBeNull();
    click('.pr-open-term-send');
    await settle(60);
    expect(host.sent).toEqual([]);
    type('61 days');
    expect(part.querySelector('[data-settling]')).toBeNull();
    await settle();
    click('.pr-open-term-send');
    await settle(60);
    expect(host.sent.map(([value]) => value)).toEqual(['61 days']);
  });

  it('says that it changed when the other side was first, and holds a press already on its way', async () => {
    const { host, part, open, press, stand, settle } = await start();
    await open();
    host.server.suggest('client', '50 days', host.server.now);
    press('Accept “45 days”');
    await settle(500);
    expect(host.server.now.agreed).toBeNull();
    expect(part.textContent).toContain('It changed while your answer was on its way');
    expect(stand()).toContain('50 days');
    press('Accept “50 days”');
    await settle();
    expect(host.sent).toHaveLength(1);
    await settle(1100);
    press('Accept “50 days”');
    await settle(500);
    expect(host.server.now.agreed?.by).toBe('Ada');
    expect(host.server.now.value).toBe('50 days');
  });

  it('counts a change of the sentence as a change', async () => {
    const { host, part, open, press, settle } = await start();
    await open();
    host.term.set(host.server.reword('Paid within … of sending it.'));
    await settle();
    expect(part.textContent).toContain('Read it again before you answer');
    press('Accept “45 days”');
    await settle();
    expect(host.sent).toEqual([]);
  });

  it('keeps what someone is writing when the other side changes it, and lets go when it is agreed', async () => {
    const { host, part, open, press, type, settle } = await start();
    await open();
    press('Suggest Something Else');
    await settle();
    type('60 days');
    host.term.set(host.server.suggest('client', '50 days', host.server.now));
    await settle();
    expect(part.querySelector('textarea')!.value).toBe('60 days');
    expect(document.activeElement).toBe(part.querySelector('textarea'));
    expect(part.textContent).toContain('This has changed');
    // Someone else on this side accepts it.
    host.term.set(host.server.accept('studio', host.server.now));
    await settle();
    expect(part.querySelector('textarea')).toBeNull();
    expect(part.dataset['state']).toBe('agreed');
  });

  it('says so when nothing comes back, and the same answer can go again', async () => {
    const { host, part, turn, open, press, settle } = await start();
    const way = host.way;
    host.way = async (at) => { at(); throw new Error('reply lost'); };
    await open();
    press('Accept “45 days”');
    await settle(500);
    expect(part.textContent).toContain("We couldn't confirm your answer");
    expect(turn().textContent).toContain('Not confirmed');
    expect(part.dataset['state']).toBe('yours');
    host.way = way;
    press('Accept “45 days”');
    await settle(500);
    expect(part.dataset['state']).toBe('agreed');
    expect(part.textContent).not.toContain('changed');
    expect(host.server.accepted).toHaveLength(1);
  });

  it('takes back "not confirmed" when the data shows that it arrived', async () => {
    const { host, part, open, press, type, settle } = await start();
    host.way = async (at) => { at(); throw new Error('reply lost'); };
    await open();
    press('Suggest Something Else');
    await settle();
    type('60 days');
    await settle();
    press('Suggest “60 days”');
    await settle(20);
    expect(part.textContent).toContain("We couldn't confirm your answer");
    expect(part.querySelector('textarea')!.value).toBe('60 days');
    host.term.set(host.server.now);
    await settle();
    expect(part.textContent).not.toContain("We couldn't confirm your answer");
    expect(part.textContent).not.toContain('This has changed');
    expect(part.dataset['state']).toBe('waiting');
  });

  it('never goes back: not for data that is behind, nor for a reply that comes late', async () => {
    const { host, part, open, press, settle } = await start((h) => (h.keep = false));
    await open();
    press('Accept “45 days”');
    await settle(500);
    expect(part.dataset['state']).toBe('agreed');
    host.term.set({ ...START });
    await settle();
    expect(part.dataset['state']).toBe('agreed');
    // A newer version does open it again.
    host.term.set(host.server.suggest('client', '50 days', host.server.now));
    await settle();
    expect(part.dataset['state']).toBe('yours');
  });

  it("doesn't count a reply that doesn't say what stands", async () => {
    const loud = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { host, part, open, press, settle } = await start();
    await open();
    for (const reply of [undefined, { ...START, id: 'price', version: 9 }, { ...START, version: undefined }, { id: 'pay', version: 9 }]) {
      host.way = async () => reply as unknown as PrimalTerm;
      press('Accept “45 days”');
      await settle(500);
      expect(part.dataset['state']).toBe('yours');
      expect(part.textContent).toContain("We couldn't confirm your answer");
    }
    expect(loud).toHaveBeenCalledTimes(3);
    loud.mockRestore();
  });

  it('gives no answers to someone who only reads', async () => {
    const { part, turn, open, answers, stand } = await start((h) => h.side.set(null));
    expect(turn().textContent).toContain('Open');
    await open();
    expect(answers()).toEqual([]);
    expect(stand()).toContain('Suggested by Dana');
    expect(part.dataset['state']).toBe('open');
  });

  it('starts empty, and either side may suggest first', async () => {
    const blank = { ...START, value: '', was: null, side: '', by: '' };
    const { host, part, sentence, open, answers, press, type, settle } = await start((h) => { h.term.set(blank); h.server.now = blank; });
    expect(sentence()).toBe('not suggested yet');
    await open();
    expect(answers()).toEqual(['Make a Suggestion']);
    press('Make a Suggestion');
    await settle();
    type('45 days');
    await settle();
    press('Suggest “45 days”');
    await settle(60);
    expect(part.dataset['state']).toBe('waiting');
    expect(host.server.now.value).toBe('45 days');
  });

  it('shows what it has when the server left out a name or a time', async () => {
    const { host, part, open, stand, settle } = await start((h) => h.term.set({ ...START, by: undefined, at: 'soon', was: undefined } as unknown as PrimalTerm));
    await open();
    expect(stand()).toContain('Suggested by Dana, time unknown');
    host.term.set({ ...START, version: 3, agreed: {} } as unknown as PrimalTerm);
    await settle();
    expect(part.dataset['state']).toBe('agreed');
    expect(part.textContent).not.toMatch(/undefined|null|NaN/);
  });

  it('says that an answer was not taken when the server hands back the same version', async () => {
    const { host, part, turn, open, press, settle } = await start();
    host.way = async () => host.server.now;
    await open();
    press('Accept “45 days”');
    await settle(500);
    expect(part.textContent).toContain("Your answer wasn't taken");
    expect(turn().textContent).toContain('Your turn');
    host.term.set(host.server.suggest('client', '50 days', host.server.now));
    await settle();
    expect(part.textContent).not.toContain("Your answer wasn't taken");
  });

  it('never shows one side what the other was writing, or what became of their answer', async () => {
    const { host, part, open, press, type, settle, turn } = await start();
    await open();
    press('Suggest Something Else');
    await settle();
    type('60 days');
    await settle();
    press('Suggest “60 days”');
    host.side.set('client');
    await settle(60);
    expect(turn().getAttribute('aria-expanded')).toBe('false');
    expect(part.dataset['state']).toBe('yours');
    await open();
    // The new words are held for a moment, as for anyone.
    await settle(1100);
    expect(part.textContent).not.toContain('while your answer was on its way');
    press('Suggest Something Else');
    await settle();
    expect(part.querySelector('textarea')!.value).toBe('60 days');
    type('a draft of theirs');
    host.side.set('studio');
    await settle();
    await open();
    expect(part.querySelector('textarea')).toBeNull();
    press('Change Suggestion');
    await settle();
    expect(part.querySelector('textarea')!.value).toBe('60 days');
  });

  it('leaves everything with the term it belongs to', async () => {
    const { host, part, open, press, type, settle, turn } = await start();
    host.way = async (at) => { await new Promise((r) => setTimeout(r, 50)); at(); throw new Error('lost'); };
    await open();
    press('Suggest Something Else');
    await settle();
    type('60 days');
    await settle();
    press('Suggest “60 days”');
    host.term.set({ ...START, id: 'price', name: 'Price', value: '$4,800', was: null });
    await settle(100);
    expect(turn().getAttribute('aria-expanded')).toBe('false');
    expect(turn().textContent).toContain('Your turn: Price');
    expect(part.querySelector('textarea')).toBeNull();
    host.term.set(START);
    await settle();
    expect(turn().textContent).toContain('Not confirmed');
  });

  it('warns while developing about a version that stands still, and a clause with no place for the value', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host, settle } = await start();
    const warned = (words: string) => warn.mock.calls.some(([said]) => String(said).includes(words));
    expect(warn).not.toHaveBeenCalled();
    host.term.set({ ...START, value: '50 days' });
    await settle();
    expect(warned('its version is still 2')).toBe(true);
    host.term.set({ ...START, version: 3, clause: 'Paid within 50 days.' });
    await settle();
    expect(warned('its clause has no …')).toBe(true);
    warn.mockRestore();
  });

  it('speaks Hebrew', async () => {
    const { host, turn, open, answers, settle } = await start();
    host.preferences.speak(primalHebrew);
    await settle();
    await open();
    expect(turn().textContent).toContain('תורך');
    expect(answers()).toEqual(['הסכמה ל„45 days”', 'הצעה אחרת']);
    document.documentElement.removeAttribute('dir');
    document.documentElement.removeAttribute('lang');
  });

  // Both sides, a lossy way there and back, and data that is late or behind, in many orders. What is on
  // screen must always have been true of the server, never go back, and an acceptance must be of the words read.
  for (let part = 0; part < 3; part++)
    it(`is never wrong about the server, whatever comes in whatever order (${part + 1} of 3)`, async () => {
      for (let seed = part * 4 + 1; seed <= part * 4 + 4; seed++) {
        let n = seed * 7919;
        const pick = (max: number) => ((n = (n * 1103515245 + 12345) & 0x7fffffff), (n >> 8) % max);
        const { fixture, host, part: el, turn, stand, settle, type } = await start((h) => { h.keep = seed % 2 === 0; });
        const { server } = host;
        host.way = async (at) => {
          const lost = pick(5);
          const slow = pick(4) * 5;
          await new Promise((r) => setTimeout(r, slow));
          if (lost === 0) throw new Error('never arrived');
          const now = at();
          await new Promise((r) => setTimeout(r, slow));
          if (lost === 1) throw new Error('reply lost');
          return now;
        };
        turn().click();
        await settle();
        let highest = 0;
        const trail: string[] = [];
        const read: string[] = [];
        for (let i = 0; i < 40; i++) {
          const buttons = [...el.querySelectorAll<HTMLButtonElement>('.pr-open-term-actions button')];
          const [name, act] = (
            [
              ['press', () => buttons[pick(buttons.length || 1)]?.click()],
              ['press', () => buttons[0]?.click()],
              ['type', () => el.querySelector('textarea') && type(`${40 + pick(4)} days`)],
              ['they suggest', () => server.suggest('client', `${40 + pick(4)} days`, server.now)],
              ['they accept', () => server.accept('client', server.now)],
              ['the sentence changes', () => pick(3) === 0 && server.reword(`Paid within … of ${pick(9)}.`)],
              ['data arrives', () => host.term.set(server.now)],
              ['data is behind', () => host.term.set(server.past[pick(server.past.length)])],
              ['open or close', () => pick(3) === 0 && turn().click()],
              ['wait', () => undefined],
            ] as [string, () => void][]
          )[pick(10)];
          trail.push(name);
          act();
          await settle(pick(3) * 4 + (pick(20) === 0 ? 1050 : 0));
          const where = `seed ${seed}: ${trail.join(', ')}`;
          const value = stand().match(/\d+ days/)?.[0];
          if (value) read.push(value);
          const agreed = el.dataset['state'] === 'agreed';
          // Some version of the server's said exactly this, and it isn't older than what was seen before.
          const said = server.past.filter((t) => t.value === value && !!t.agreed === agreed && (agreed || (t.side === 'studio') === (el.dataset['state'] === 'waiting')));
          const newest = Math.max(...said.map((t) => t.version));
          expect(newest, where).toBeGreaterThanOrEqual(highest);
          highest = Math.max(highest, Math.min(...said.map((t) => t.version).filter((v) => v >= highest)));
          for (const seen of server.accepted) expect(read, where).toContain(seen.value);
        }
        await settle(60);
        host.term.set(server.now);
        await settle();
        // Once everything is in, it says what the server says.
        expect(stand(), `seed ${seed}`).toContain(server.now.value);
        expect(el.dataset['state'] === 'agreed', `seed ${seed}`).toBe(!!server.now.agreed);
        fixture.destroy();
      }
    }, 60000);
});
