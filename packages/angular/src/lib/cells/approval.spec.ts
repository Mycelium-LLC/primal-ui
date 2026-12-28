import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_CELLS } from '../cells';
import { PrimalAsked, PrimalDecision } from './approval';

@Component({
  imports: [PRIMAL_CELLS],
  template: `
    <primal-approval [request]="request()" [facts]="facts()" [agent]="agent()" [action]="action()" [undo]="undo()" [approveLabel]="label()" [approve]="approve" [decline]="decline" [decision]="decision()" (decisionChange)="took($event)">
      <p>Sent: {{ sent() }}</p>
    </primal-approval>
  `,
})
class Host {
  readonly request = signal('r1/2');
  readonly agent = signal('Desk');
  readonly facts = signal([{ name: 'To', value: '14 customers' }]);
  readonly action = signal('Send 14 reminders');
  readonly label = signal<string | undefined>('Send Reminders');
  readonly undo = signal<string | null>(null);
  readonly sent = signal(0);
  asked: PrimalAsked[] = [];
  reply: Partial<PrimalDecision> | undefined;
  readonly decision = signal<PrimalDecision | null>(null);
  answers: string[] = [];
  now = (): PrimalAsked => ({ request: this.request(), agent: this.agent(), action: this.action(), facts: this.facts(), undo: this.undo() });
  fail = false;
  /** Whether the app keeps a decision as it comes. */
  keep = true;
  last?: PrimalDecision;
  /** The questions decided here. */
  readonly told = new Set<string>();
  took(decision: PrimalDecision) {
    this.last = decision;
    this.told.add(decision.asked.request);
    if (this.keep) this.decision.set(decision);
  }
  serve?: (outcome: 'approved' | 'declined', reason: string, asked: PrimalAsked) => Promise<PrimalDecision>;
  readonly approve = (asked: PrimalAsked) => (this.asked.push(asked), this.answer('approved', '', asked));
  readonly decline = (reason: string, asked: PrimalAsked) => this.answer('declined', reason, asked);
  private async answer(outcome: 'approved' | 'declined', reason: string, asked: PrimalAsked): Promise<PrimalDecision> {
    if (this.serve) return this.serve(outcome, reason, asked);
    this.answers.push(outcome + reason);
    await new Promise((r) => setTimeout(r, 50));
    if (this.fail) throw new Error('down');
    return { outcome, by: 'Ada', at: new Date(), reason, asked, ...this.reply };
  }
}

const buttons = (root: HTMLElement) => [...root.querySelectorAll('button')].map((b) => b.textContent!.trim());
const type = (root: HTMLElement, words: string) => {
  const box = root.querySelector('textarea')!;
  box.value = words;
  box.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('PrimalApproval', () => {
  const start = async () => {
    const fixture = TestBed.createComponent(Host);
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    const settle = async (ms = 0) => {
      await new Promise((r) => setTimeout(r, ms));
      fixture.detectChanges();
      await fixture.whenStable();
    };
    await settle();
    const press = (name: string) => {
      const b = [...root.querySelectorAll('button')].find((x) => x.textContent!.trim() === name)!;
      b.focus();
      b.click();
    };
    return { host: fixture.componentInstance, root, settle, press, fixture };
  };

  it('says whether the step can be undone, either way', async () => {
    const { host, root, settle } = await start();
    expect(root.textContent).toContain("Can't be undone");
    host.undo.set('until 18:00');
    await settle();
    expect(root.textContent).toContain('Can be undone: until 18:00');
  });

  it('records the answer where the buttons were, and focus lands on it', async () => {
    const { host, root, settle, press } = await start();
    press('Send Reminders');
    await settle(500);
    expect(host.decision()?.outcome).toBe('approved');
    expect(root.querySelector('button')).toBeNull();
    expect(root.querySelector('.pr-approval-record')!.textContent).toContain('Approved by Ada');
    expect(document.activeElement).toBe(root.querySelector('.pr-approval-record'));
  });

  it('takes one answer at a time', async () => {
    const { host, settle, press } = await start();
    press('Send Reminders');
    await settle();
    press('Decline Step');
    await settle(500);
    expect(host.answers).toEqual(['approved']);
  });

  it('stays open when the answer is not sent, and keeps the reason', async () => {
    const { host, root, settle, press } = await start();
    host.fail = true;
    press('Decline Step');
    await settle();
    const reason = root.querySelector('textarea')!;
    expect(document.activeElement).toBe(reason);
    reason.value = 'Call them';
    reason.dispatchEvent(new Event('input', { bubbles: true }));
    press('Decline Step');
    await settle(500);
    expect(host.decision()).toBeNull();
    expect(root.textContent).toContain("We couldn't confirm your answer");
    expect(root.querySelector('textarea')!.value).toBe('Call them');
    host.fail = false;
    press('Decline Step');
    await settle(500);
    expect(host.decision()?.reason).toBe('Call them');
  });

  it('gives way to a decision made elsewhere', async () => {
    const { host, root, settle } = await start();
    host.decision.set({ outcome: 'withdrawn', by: 'Desk', at: Date.now(), asked: host.now() });
    await settle();
    expect(root.querySelector('button')).toBeNull();
    expect(root.textContent).toContain('Withdrawn by Desk');
  });

  it('starts afresh when it is asked again, as a new question', async () => {
    const { host, root, settle, press } = await start();
    press('Decline Step');
    await settle();
    press('Decline Step');
    await settle(500);
    expect(host.decision()?.outcome).toBe('declined');
    host.request.set('r1/2 again');
    await settle();
    expect(root.querySelector('textarea')).toBeNull();
    expect(root.textContent).toContain('Send Reminders');
    expect(root.textContent).toContain('Desk asks for your approval');
  });

  it('drops an answer that arrives on another question, and says what it was to', async () => {
    const { host, root, settle, press } = await start();
    press('Send Reminders');
    await settle();
    host.request.set('r2/2');
    host.action.set('Delete 2,300 customers');
    await settle();
    expect(root.textContent).toContain('“Send 14 reminders”, and is still on its way');
    await settle(500);
    expect(host.decision()).toBeNull();
    expect(root.querySelector('.pr-approval-record')).toBeNull();
    expect(root.textContent).toContain('“Send 14 reminders”: Approved by Ada');
    expect(buttons(root)).toEqual(['Send Reminders', 'Decline Step']);
    await settle(1100);
    press('Decline Step');
    await settle();
    press('Decline Step');
    await settle(500);
    expect(root.querySelector('.pr-approval-record')!.textContent).toContain('Declined by Ada');
    expect(host.asked.map((a) => a.action)).toEqual(['Send 14 reminders']);
  });

  it('leaves a decision and a half-typed reason with the question they were given to', async () => {
    const { host, root, settle, press } = await start();
    press('Decline Step');
    await settle();
    type(root, 'Call them');
    host.request.set('r2/2');
    await settle(1100);
    expect(root.querySelector('textarea')).toBeNull();
    press('Send Reminders');
    await settle(500);
    expect(root.querySelector('.pr-approval-record')).not.toBeNull();
    // The app's own data still has the decision to the last question.
    host.request.set('r3/2');
    await settle();
    expect(root.querySelector('.pr-approval-record')).toBeNull();
    expect(buttons(root)).toHaveLength(2);
  });

  it('keeps the words it was given to when the step changes on the way', async () => {
    const { host, root, settle, press } = await start();
    press('Send Reminders');
    await settle();
    host.action.set('Send 1,400 reminders');
    host.facts.set([{ name: 'To', value: '1,400 customers' }]);
    await settle();
    expect(root.textContent).toContain('Send 14 reminders');
    await settle(500);
    expect(root.textContent).toContain('Approved by Ada');
    expect(root.textContent).toContain('Send 14 reminders');
    expect(root.textContent).toContain('14 customers');
    expect(root.textContent).not.toContain('1,400');
  });

  // The app may keep the decision (two-way), have it only here, or hand the same object back late.
  for (const held of ['by the app', 'only here', 'as the same object, later'] as const) {
    it(`never asks again for a decided step, with the decision held ${held}`, async () => {
      const { host, root, settle, press } = await start();
      host.undo.set('Until 18:00');
      host.keep = held === 'by the app';
      await settle(1100);
      press('Send Reminders');
      // The undo time may begin before the reply is back, or with it.
      await settle();
      host.undo.set('Until 18:20');
      await settle(500);
      const stands = () => {
        expect(buttons(root)).toEqual([]);
        expect(root.querySelector('.pr-approval-record')!.textContent).toContain('Approved by Ada');
        expect(root.querySelector('.pr-approval-action')!.textContent).toBe('Send 14 reminders');
        expect(root.textContent).not.toContain('The question has changed');
      };
      stands();
      if (held === 'as the same object, later') host.decision.set(host.last!);
      host.undo.set(null);
      await settle();
      stands();
      host.sent.set(3);
      await settle();
      stands();
      expect(root.textContent).toContain('Sent: 3');
      host.facts.set([{ name: 'To', value: '11 customers' }]);
      host.action.set('Reminders sent');
      await settle();
      stands();
      expect(host.answers).toEqual(['approved']);
    });
  }

  it('shows the first decision in its own words, never on the wording just declined', async () => {
    const { host, root, settle, press } = await start();
    const first = { outcome: 'approved', by: 'Noa', at: Date.now(), asked: host.now() } as const;
    host.action.set('Send 1,400 reminders');
    await settle(1100);
    host.reply = first;
    press('Decline Step');
    await settle();
    press('Decline Step');
    await settle(500);
    expect(root.querySelector('.pr-approval-action')!.textContent).toBe('Send 14 reminders');
    expect(root.textContent).toContain('Approved by Noa');
  });

  it("doesn't count a reply to another question, or one that doesn't say", async () => {
    const { host, root, settle, press } = await start();
    const loud = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const reply of [{ asked: { ...host.now(), request: 'r0/2' } }, { asked: undefined }, { outcome: undefined }]) {
      host.reply = reply;
      press('Send Reminders');
      await settle(500);
      expect(root.querySelector('.pr-approval-record')).toBeNull();
      expect(root.textContent).toContain("We couldn't confirm your answer");
    }
    expect(loud).toHaveBeenCalledTimes(3);
    loud.mockRestore();
  });

  it("doesn't take a press for a question that changed a moment ago", async () => {
    const { host, root, settle, press } = await start();
    root.querySelector('button')!.focus();
    host.action.set('Send 1,400 reminders');
    await settle();
    expect(root.textContent).toContain('Read it again before you decide');
    expect(document.activeElement).toBe(root.querySelector('.pr-approval-action'));
    press('Send Reminders');
    await settle(100);
    expect(host.answers).toEqual([]);
    await settle(1100);
    press('Send Reminders');
    await settle(500);
    expect(host.decision()?.asked.action).toBe('Send 1,400 reminders');
  });

  it('keeps what someone is writing when the same question changes', async () => {
    const { host, root, settle, press } = await start();
    press('Decline Step');
    await settle();
    type(root, 'Call them');
    host.undo.set('Until 18:00');
    await settle();
    expect(root.querySelector('textarea')!.value).toBe('Call them');
    expect(document.activeElement).toBe(root.querySelector('textarea'));
    expect(root.textContent).toContain('The question has changed');
  });

  it('warns while developing when two different questions share a request', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { settle } = await start();
    const other = TestBed.createComponent(Host);
    other.componentInstance.action.set('Delete 2,300 customers');
    other.detectChanges();
    await settle();
    expect(warn.mock.calls.some(([said]) => String(said).includes('two different questions'))).toBe(true);
    warn.mockRestore();
  });

  it('never lets the approving button say nothing, or the opposite', async () => {
    const { host, root, settle } = await start();
    for (const label of ['', '  ', 'decline  step!', 'Keep Deciding', undefined]) {
      host.label.set(label);
      await settle();
      expect(buttons(root)[0]).toBe('Approve Step');
    }
  });

  it('shows a decision without a readable time', async () => {
    const { host, root, settle } = await start();
    for (const at of ['soon', undefined]) {
      host.decision.set({ outcome: 'approved', by: 'Ada', at: at as string, asked: host.now() });
      await settle();
      expect(root.textContent).toContain('Approved by Ada, time unknown');
    }
  });

  it('stays decided when the data loses a decision someone else gave', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host, root, settle } = await start();
    host.decision.set({ outcome: 'approved', by: 'Noa', at: Date.now(), asked: host.now() });
    await settle();
    host.decision.set(null);
    host.action.set('Send 1,400 reminders');
    await settle();
    expect(buttons(root)).toEqual([]);
    expect(root.querySelector('.pr-approval-record')!.textContent).toContain('Approved by Noa');
    expect(root.querySelector('.pr-approval-action')!.textContent).toBe('Send 14 reminders');
    expect(warn.mock.calls.some(([said]) => String(said).includes('is gone from [decision]'))).toBe(true);
    // It is still only for the question it was given to.
    host.request.set('r2/2');
    await settle();
    expect(buttons(root)).toHaveLength(2);
    warn.mockRestore();
  });

  it('says so when the answer to the question before never was confirmed', async () => {
    const { host, root, settle, press } = await start();
    host.fail = true;
    press('Send Reminders');
    await settle();
    host.request.set('r2/2');
    host.action.set('Delete 2,300 customers');
    await settle();
    expect(root.textContent).toContain('is still on its way');
    await settle(500);
    const said = () => root.querySelector('[role="alert"]')?.textContent ?? '';
    expect(said()).toContain("We couldn't confirm your earlier answer");
    expect(said()).toContain('It was to “Send 14 reminders”');
    expect(root.textContent).not.toContain('is still on its way');
    // Also once the new question is answered.
    host.fail = false;
    await settle(700);
    press('Send Reminders');
    await settle(500);
    expect(root.querySelector('.pr-approval-record')!.textContent).toContain('Approved by Ada');
    expect(said()).toContain('It was to “Send 14 reminders”');
    // The question after that one starts without it.
    host.request.set('r3/2');
    await settle();
    expect(said()).toBe('');
  });

  it('warns while developing about a decision to a question that was never here, not about one a step behind', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host, root, settle } = await start();
    const warned = () => warn.mock.calls.some(([said]) => String(said).includes('was never here'));
    host.decision.set({ outcome: 'approved', by: 'Noa', at: Date.now(), asked: host.now() });
    await settle();
    host.request.set('r2/2');
    await settle();
    expect(warned()).toBe(false);
    host.decision.set({ outcome: 'approved', by: 'Noa', at: Date.now(), asked: { ...host.now(), request: 'r2-2' } });
    await settle();
    expect(warned()).toBe(true);
    expect(buttons(root)).toHaveLength(2);
    warn.mockRestore();
  });

  it('shows a decision that came with only part of what was asked', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host, root, settle } = await start();
    for (const asked of [{ request: 'r1/2' }, { request: 'r1/2', agent: null, action: 'Send 12 reminders' }]) {
      host.decision.set({ outcome: 'approved', by: 'Noa', at: Date.now(), asked: asked as unknown as PrimalAsked });
      await settle();
      expect(root.textContent).toContain('Desk asked for approval');
      expect(root.textContent).not.toMatch(/undefined|null/);
      expect(root.querySelector('.pr-approval-action')!.textContent).toBe(asked.action ?? 'Send 14 reminders');
      expect(root.querySelector('dl')).toBeNull();
    }
    expect(warn.mock.calls.some(([said]) => String(said).includes('has no agent, action, facts, undo'))).toBe(true);
    warn.mockRestore();
  });

  it('counts another agent as a change', async () => {
    const { host, root, settle, press } = await start();
    host.agent.set('Ledger');
    await settle();
    expect(root.textContent).toContain('The question has changed');
    press('Send Reminders');
    await settle(100);
    expect(host.answers).toEqual([]);
  });

  // Every state against every change, in many orders, with a server that decides a question once.
  // What is on screen must always be true of that server.
  it('is never wrong about the server, whatever comes in whatever order', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (let seed = 1; seed <= 15; seed++) {
      let n = seed * 7919;
      const pick = (max: number) => ((n = (n * 1103515245 + 12345) & 0x7fffffff), (n >> 8) % max);
      const { host, root, settle, fixture } = await start();
      const server = new Map<string, PrimalDecision>();
      const seenHere = new Set<string>();
      host.serve = async (outcome, reason, asked) => {
        const lost = pick(5);
        const slow = pick(4) * 5;
        await new Promise((r) => setTimeout(r, slow));
        if (lost === 0) throw new Error('never arrived');
        if (!server.has(asked.request)) server.set(asked.request, { outcome, by: 'Ada', at: Date.now(), reason, asked });
        await new Promise((r) => setTimeout(r, slow));
        if (lost === 1) throw new Error('reply lost');
        return server.get(asked.request)!;
      };
      let q = 1;
      const trail: string[] = [];
      for (let i = 0; i < 30; i++) {
        const [name, act] = (
          [
            ['press', () => { const all = [...root.querySelectorAll('button')]; all[pick(all.length || 1)]?.click(); }],
            ['press', () => root.querySelector('button')?.click()],
            ['undo', () => host.undo.set([null, 'Until 18:00', 'Until 18:20'][pick(3)])],
            ['words', () => host.action.set(`Send ${pick(4)} reminders`)],
            ['facts', () => host.facts.set([{ name: 'To', value: `${pick(4)} customers` }])],
            ['inside', () => host.sent.update((v) => v + 1)],
            ['next question', () => { host.request.set(`q${++q}`); host.action.set(`Send ${pick(4)} reminders`); }],
            ['data arrives', () => { const known = server.get(host.request()) ?? null; host.decision.set(known); if (known) host.told.add(host.request()); }],
            ['data is behind', () => host.decision.set(null)],
            ['wait', () => undefined],
          ] as [string, () => void][]
        )[pick(10)];
        trail.push(name);
        act();
        await settle(pick(3) * 4);
        const where = `seed ${seed}: ${trail.join(', ')}`;
        const record = root.querySelector('.pr-approval-record');
        const now = host.request();
        const action = root.querySelector('.pr-approval-action')!.textContent;
        const facts = root.querySelector('dd')!.textContent;
        if (record) {
          const truth = server.get(now)!;
          expect(truth, where).toBeDefined();
          expect(record.textContent, where).toContain(truth.outcome === 'approved' ? 'Approved by Ada' : 'Declined by Ada');
          expect([action, facts], where).toEqual([truth.asked.action, truth.asked.facts[0].value]);
          expect(buttons(root), where).toEqual([]);
        } else {
          expect(buttons(root), where).toHaveLength(2);
          // It may not know of a decision, but it never forgets one it was given or shown here.
          expect(seenHere.has(now) && host.told.has(now), where).toBe(false);
          if (!root.querySelector('[aria-busy]')) expect([action, facts], where).toEqual([host.action(), host.facts()[0].value]);
        }
        if (record) seenHere.add(now);
      }
      fixture.destroy();
    }
  }, 30000);
});
