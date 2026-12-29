import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_CELLS } from '../cells';
import { PrimalPreferences } from '../preferences';
import { primalHebrew } from '../words';
import { PrimalMark, PrimalSignatureLine } from './signature';

const START: PrimalSignatureLine = { id: 'ada', version: 3, document: 'Website agreement', statement: 'I agree to this agreement as written above.', signer: 'Ada Shapiro', signed: null };

/** The server that keeps the line: it takes a signature only to the words it has. */
class Server {
  now = START;
  /** What each signature it took was to. */
  readonly taken: PrimalSignatureLine[] = [];
  sign(mark: PrimalMark, seen: PrimalSignatureLine): PrimalSignatureLine {
    if (seen.version !== this.now.version || this.now.signed) return this.now;
    this.taken.push(seen);
    return (this.now = { ...this.now, signed: { mark, at: '2026-11-03T09:12:00' } });
  }
  reword(statement: string): PrimalSignatureLine {
    return (this.now = { ...this.now, statement, version: this.now.version + 1, signed: null });
  }
}

@Component({ imports: [PRIMAL_CELLS], template: `<primal-signature [line]="line()" [wordsVersion]="words() ?? line().version" [sign]="mine() ? sign : null" (lineChange)="took($event)" />` })
class Host {
  readonly preferences = inject(PrimalPreferences);
  readonly line = signal(START);
  /** The version of the words on the page, when they came another way than the line. */
  readonly words = signal<number | null>(null);
  readonly mine = signal(true);
  readonly server = new Server();
  keep = true;
  sent: [PrimalMark, PrimalSignatureLine][] = [];
  way: (at: () => PrimalSignatureLine) => Promise<PrimalSignatureLine> = async (at) => {
    await new Promise((r) => setTimeout(r, 20));
    return at();
  };
  took(line: PrimalSignatureLine) {
    if (this.keep) this.line.set(line);
  }
  readonly sign = (mark: PrimalMark, seen: PrimalSignatureLine) => (this.sent.push([mark, seen]), this.way(() => this.server.sign(mark, seen)));
}

describe('PrimalSignature', () => {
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

  const start = async (set?: (host: Host) => void) => {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    set?.(host);
    document.body.append(fixture.nativeElement);
    fixture.autoDetectChanges();
    const settle = async (ms = 0) => {
      await new Promise((r) => setTimeout(r, ms));
      await fixture.whenStable();
    };
    await settle();
    const part = (fixture.nativeElement as HTMLElement).querySelector('primal-signature') as HTMLElement;
    const pad = () => part.querySelector('.pr-signature-pad') as SVGSVGElement;
    const pointer = (type: string, x: number, y: number, more: PointerEventInit = {}) => {
      const el = pad();
      el.setPointerCapture = () => {};
      el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 450, height: 150 }) as DOMRect;
      el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, buttons: 1, ...more }));
    };
    const draw = () => {
      pointer('pointerdown', 20, 80);
      for (const [x, y] of [[60, 20], [100, 100], [160, 40]]) pointer('pointermove', x, y);
      pointer('pointerup', 160, 40);
    };
    const button = (name: string) => [...part.querySelectorAll('button')].find((b) => b.textContent!.trim() === name)!;
    const press = (name: string) => (button(name).focus(), button(name).click());
    const type = (name: string) => {
      const box = part.querySelector('textarea')!;
      box.value = name;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const ink = () => part.querySelector('.pr-signature-ink path')?.getAttribute('d') ?? '';
    return { fixture, host, part, settle, pad, pointer, draw, button, press, type, ink, says: () => part.textContent!.replace(/\s+/g, ' ') };
  };
  const SIGN = 'Sign “Website agreement”';
  afterEach(() => {
    document.body.replaceChildren();
    // Hebrew turned the page around, and other tests share it.
    for (const name of ['dir', 'lang']) document.documentElement.removeAttribute(name);
  });

  it('signs by hand: exactly the words on screen, with a path the docs describe, and focus on the record', async () => {
    const { host, part, settle, draw, press, says } = await start();
    expect(says()).toContain('I agree to this agreement as written above.');
    draw();
    await settle();
    press(SIGN);
    await settle(60);
    expect(host.sent).toHaveLength(1);
    expect(host.sent[0][1]).toBe(START);
    expect(host.sent[0][0]).toEqual({ how: 'drawn', path: 'M40 160Q120 40 160 120Q200 200 260 140L320 80' });
    expect(part.dataset['state']).toBe('signed');
    expect(says()).toContain('Signed by hand, Nov 3, 2026');
    expect(document.activeElement?.className).toBe('pr-signature-line');
    expect(part.querySelector('button')).toBeNull();
  });

  it('signs by typing, from the keyboard, and Enter in the field signs nothing', async () => {
    const { host, part, settle, press, type, says } = await start();
    press('Type Name Instead');
    await settle();
    const field = part.querySelector('textarea')!;
    expect(document.activeElement).toBe(field);
    type('  Ada   Shapiro ');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    field.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(host.sent).toHaveLength(0);
    await settle();
    press(SIGN);
    await settle(60);
    expect(host.sent[0][0]).toEqual({ how: 'typed', name: 'Ada Shapiro' });
    expect(says()).toContain('Signed by typing');
  });

  it('says why it cannot be signed: for nothing, for a dot, and for spaces', async () => {
    const { host, settle, pointer, press, type, says } = await start();
    press(SIGN);
    await settle();
    expect(says()).toContain('Draw your signature first, or type your name instead.');
    pointer('pointerdown', 20, 20);
    pointer('pointerup', 20, 20);
    await settle();
    press(SIGN);
    press('Type Name Instead');
    await settle();
    type('   ');
    await settle();
    press(SIGN);
    await settle();
    expect(says()).toContain('Type your name first.');
    expect(host.sent).toHaveLength(0);
  });

  it('draws with one pointer at a time, only with its main button, and clears', async () => {
    const { settle, pointer, draw, press, ink } = await start();
    pointer('pointerdown', 20, 20, { button: 2 });
    pointer('pointermove', 90, 90);
    await settle();
    expect(ink()).toBe('');
    draw();
    await settle();
    const one = ink();
    pointer('pointerdown', 5, 5, { pointerId: 2, isPrimary: false });
    pointer('pointermove', 90, 90, { pointerId: 2 });
    // Let go outside the window, and back: it doesn't draw on.
    pointer('pointerdown', 80, 20);
    pointer('pointermove', 90, 90, { buttons: 0 });
    pointer('pointermove', 20, 90);
    await settle();
    expect(ink()).toBe(`${one}M160 40L160 40`);
    press('Clear Signature');
    await settle();
    expect(ink()).toBe('');
  });

  it('keeps what was drawn and what was typed when going between them', async () => {
    const { part, settle, draw, press, type, ink } = await start();
    draw();
    await settle();
    const drawn = ink();
    press('Type Name Instead');
    await settle();
    type('Ada');
    await settle();
    press('Draw Signature Instead');
    await settle();
    expect(ink()).toBe(drawn);
    press('Type Name Instead');
    await settle();
    expect(part.querySelector('textarea')!.value).toBe('Ada');
  });

  it('asks to read again when the words change, keeps the drawing, and holds a press on its way', async () => {
    const { host, settle, draw, press, says, ink } = await start();
    draw();
    await settle();
    const drawn = ink();
    host.line.set(host.server.reword('I agree to the new price.'));
    await settle();
    expect(says()).toContain('The document has changed');
    expect(ink()).toBe(drawn);
    press(SIGN);
    await settle();
    expect(host.sent).toHaveLength(0);
    await settle(1050);
    press(SIGN);
    await settle(60);
    expect(host.server.taken.map((l) => l.statement)).toEqual(['I agree to the new price.']);
  });

  it('never signs new words with a signature to the old ones', async () => {
    const { host, part, settle, draw, press, says } = await start();
    draw();
    await settle();
    host.server.reword('I agree to the new price.');
    press(SIGN);
    await settle(60);
    expect(host.server.taken).toHaveLength(0);
    expect(part.dataset['state']).toBe('yours');
    expect(says()).toContain('I agree to the new price.');
    expect(says()).toContain('Your signature was for what it said before');
  });

  it('signs nothing while the page still shows the old words, and waits a second once the new ones are there', async () => {
    const { host, part, settle, draw, press, says, ink } = await start((host) => host.words.set(3));
    draw();
    await settle();
    const drawn = ink();
    host.server.reword('I agree to the new price.');
    press(SIGN);
    await settle(60);
    // The answer brought the new line, and the words above are still the old ones.
    expect(says()).toContain("The new words aren't on this page yet");
    await settle(1050);
    press(SIGN);
    await settle(60);
    expect(host.sent).toHaveLength(1);
    expect(host.server.taken).toHaveLength(0);
    host.words.set(4);
    await settle();
    expect(says()).toContain('Read it again before you sign.');
    expect(says()).not.toContain("aren't on this page yet");
    press(SIGN);
    await settle(60);
    expect(host.sent).toHaveLength(1);
    expect(ink()).toBe(drawn);
    await settle(1050);
    press(SIGN);
    await settle(60);
    expect(host.server.taken.map((l) => l.version)).toEqual([4]);
    expect(part.dataset['state']).toBe('signed');
    expect(says()).not.toContain('This signature is for another version');
  });

  it('signs nothing on a line that is behind the words on the page, or beside words without a version', async () => {
    const { host, settle, draw, press, says } = await start((host) => host.words.set(4));
    draw();
    await settle();
    expect(says()).toContain("this place to sign isn't ready for them yet");
    press(SIGN);
    host.words.set(undefined as unknown as number);
    await settle();
    host.words.set(NaN);
    await settle();
    press(SIGN);
    await settle(60);
    expect(host.sent).toHaveLength(0);
  });

  it('says so when a signature belongs to other words than the page shows, and when a server signed newer ones', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { host, part, settle, draw, press, says } = await start((host) => host.words.set(3));
    host.way = async () => ({ ...START, version: 4, signed: { mark: { how: 'typed', name: 'Ada' }, at: 1 } });
    draw();
    await settle();
    press(SIGN);
    await settle(20);
    expect(part.dataset['state']).toBe('signed');
    expect(says()).toContain('This signature is for another version');
    expect(error.mock.calls.join()).toContain('version 3 was handed over, and version 4 came back signed');
    error.mockRestore();
  });

  it('keeps a long name in sight and on one line, however it is entered', async () => {
    const { part, settle, press, type } = await start();
    press('Type Name Instead');
    await settle();
    type('Ada\r\nShapiro');
    await settle();
    expect(part.querySelector('textarea')!.value).toBe('Ada Shapiro');
    expect(part.querySelector('.pr-signature-field > span')!.textContent).toContain('Ada Shapiro');
  });

  it('says so when nothing comes back, keeps the drawing, and the data can say that it arrived', async () => {
    const { host, part, settle, draw, press, says, ink } = await start();
    host.way = async (at) => (at(), Promise.reject(new Error('lost')));
    draw();
    await settle();
    press(SIGN);
    await settle(20);
    expect(says()).toContain("We couldn't confirm your signature");
    expect(ink()).not.toBe('');
    // The data a step behind says nothing new.
    host.line.set({ ...START });
    await settle();
    expect(says()).toContain("We couldn't confirm your signature");
    host.line.set(host.server.now);
    await settle();
    expect(part.dataset['state']).toBe('signed');
    expect(says()).not.toContain("couldn't confirm");
  });

  it('says that it was not taken when the server hands back the same words unsigned', async () => {
    const { host, settle, draw, press, says } = await start();
    host.way = async () => ({ ...START });
    draw();
    await settle();
    press(SIGN);
    await settle(20);
    expect(says()).toContain("Your signature wasn't taken");
  });

  it('takes no answer without the line in it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { host, settle, draw, press, says } = await start();
    host.way = async () => ({ id: 'ada', version: 3 }) as PrimalSignatureLine;
    draw();
    await settle();
    press(SIGN);
    await settle(20);
    expect(says()).toContain("We couldn't confirm your signature");
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it('never goes back: not for data that is behind, nor for a reply that comes late', async () => {
    const { host, part, settle, draw, press, says, ink } = await start();
    host.keep = false;
    draw();
    await settle();
    press(SIGN);
    await settle(60);
    expect(part.dataset['state']).toBe('signed');
    host.line.set({ ...START });
    await settle();
    expect(part.dataset['state']).toBe('signed');
    // New words do open it again.
    host.line.set(host.server.reword('I agree to the new price.'));
    await settle();
    expect(part.dataset['state']).toBe('yours');
    // On an empty line: what was drawn for the old words doesn't come back.
    expect(ink()).toBe('');
    host.line.set(host.server.taken[0]);
    await settle();
    expect(says()).toContain('I agree to the new price.');
  });

  it('keeps a late reply to old words from signing new ones', async () => {
    const { host, part, settle, draw, press } = await start();
    let answer!: (line: PrimalSignatureLine) => void;
    host.way = () => new Promise((r) => (answer = r));
    draw();
    await settle();
    press(SIGN);
    await settle();
    host.line.set(host.server.reword('I agree to the new price.'));
    await settle();
    answer({ ...START, signed: { mark: { how: 'typed', name: 'Ada' }, at: 1 } });
    await settle();
    expect(part.dataset['state']).toBe('yours');
  });

  it('sends once, however often it is pressed, and is locked on its way', async () => {
    const { host, settle, draw, press, ink } = await start();
    draw();
    await settle();
    const drawn = ink();
    press(SIGN);
    press(SIGN);
    await settle();
    draw();
    press('Clear Signature');
    press('Type Name Instead');
    await settle();
    expect(ink()).toBe(drawn);
    await settle(60);
    expect(host.sent).toHaveLength(1);
  });

  it('stops the second press of a double click, where the button was, from pressing what moved there', async () => {
    const { host, part, settle, draw } = await start();
    const after = document.body.appendChild(document.createElement('button'));
    let pressed = 0;
    after.onclick = () => pressed++;
    const click = (on: Element, y: number) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 5, clientY: y });
      Object.defineProperty(event, 'timeStamp', { value: performance.now() });
      on.dispatchEvent(event);
    };
    draw();
    await settle();
    const sign = part.querySelector('.pr-signature-sign')!;
    sign.getBoundingClientRect = () => new DOMRect(0, 0, 100, 40);
    click(sign, 5);
    await settle(60);
    expect(host.sent).toHaveLength(1);
    click(after, 5);
    expect(pressed).toBe(0);
    click(after, 90);
    expect(pressed).toBe(1);
    await settle(1000);
    click(after, 5);
    expect(pressed).toBe(2);
  });

  it('gives nothing to sign with to anyone else, and keeps what was drawn for whoever signs there', async () => {
    const { host, part, settle, draw, says, ink } = await start();
    draw();
    await settle();
    const drawn = ink();
    host.mine.set(false);
    await settle();
    expect(part.dataset['state']).toBe('waiting');
    expect(says()).toContain('Waiting for Ada Shapiro to sign');
    expect(part.querySelector('button, textarea, svg')).toBeNull();
    host.mine.set(true);
    await settle();
    expect(ink()).toBe(drawn);
    // Changed while they were away: they are told when they come back.
    host.mine.set(false);
    await settle();
    host.line.set(host.server.reword('I agree to the new price.'));
    await settle();
    expect(says()).not.toContain('The document has changed');
    host.mine.set(true);
    await settle();
    expect(says()).toContain('The document has changed');
  });

  it('shows what it has when the server left something out', async () => {
    const { part, says } = await start((host) => host.line.set({ ...START, signed: { mark: undefined as unknown as PrimalMark, at: '' } }));
    expect(part.dataset['state']).toBe('signed');
    expect(says()).toContain('Signed, time unknown');
  });

  it('warns while developing about words that change under the same version', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { host, settle } = await start();
    host.line.set({ ...START, statement: 'Something else.' });
    await settle();
    expect(warn.mock.calls.map((c) => c[0]).join()).toContain('its version is still 3');
    warn.mockRestore();
  });

  it('speaks Hebrew', async () => {
    const { host, settle, says } = await start();
    host.preferences.speak(primalHebrew);
    await settle();
    expect(says()).toContain('חתימה על „Website agreement”');
  });

  it('never shows or signs what the server does not have, in any order of events', async () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 8; run++) {
      const { fixture, host, part, settle, draw, says } = await start((host) => host.words.set(3));
      const past = [host.server.now];
      const late: (() => void)[] = [];
      const signedBy: string[] = [];
      host.way = (at) => new Promise((yes, no) => late.push(() => {
        const lost = random(4) === 0;
        const now = random(5) === 0 ? host.server.now : at();
        past.push(host.server.now);
        if (lost) no(new Error('lost')); else yes(now);
      }));
      let highest = 0;
      for (let step = 0; step < 40; step++) {
        const what = random(8);
        if (what === 0) past.push(host.server.reword(`Words ${run}.${step}`));
        else if (what === 1) host.line.set(host.server.now);
        else if (what === 2) host.line.set(past[random(past.length)]);
        else if (what === 3) late.splice(random(late.length || 1), 1)[0]?.();
        else if (what === 7) host.words.set(random(3) ? host.server.now.version : past[random(past.length)].version);
        else if (what === 4) { if (part.querySelector('.pr-signature-pad')) draw(); }
        else { const b = part.querySelector<HTMLButtonElement>('.pr-signature-sign'); if (b) { const read = says(); const n = host.sent.length; b.click(); if (host.sent.length > n) { expect(host.sent[n][1].version).toBe(host.words()); expect(read).toContain(host.sent[n][1].statement); signedBy.push(host.sent[n][1].statement); } } }
        await settle();
        const on = past.filter((l) => says().includes(l.statement) && (part.dataset['state'] === 'signed') === !!l.signed);
        expect(on.length).toBeGreaterThan(0);
        const rank = Math.max(...on.map((l) => l.version * 2 + (l.signed ? 1 : 0)));
        // A signature on its way holds the words it was given to.
        expect(rank).toBeGreaterThanOrEqual(highest);
        highest = rank;
      }
      for (const line of host.server.taken) expect(signedBy).toContain(line.statement);
      fixture.destroy();
    }
  });
});
