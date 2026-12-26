import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_CELLS } from '../cells';
import { PrimalAsked, PrimalDecision } from './approval';

@Component({
  imports: [PRIMAL_CELLS],
  template: `
    <primal-approval [request]="request()" [version]="version()" agent="Desk" [action]="action()" [undo]="undo()" [approveLabel]="label()" [approve]="approve" [decline]="decline" [(decision)]="decision">
      <p>To 14 customers</p>
    </primal-approval>
  `,
})
class Host {
  readonly request = signal('r1/2');
  readonly version = signal('');
  readonly action = signal('Send 14 reminders');
  readonly label = signal<string | undefined>('Send Reminders');
  readonly undo = signal<string | null>(null);
  asked: PrimalAsked[] = [];
  reply: Partial<PrimalDecision> | undefined;
  readonly decision = signal<PrimalDecision | null>(null);
  answers: string[] = [];
  fail = false;
  readonly approve = (asked: PrimalAsked) => (this.asked.push(asked), this.answer('approved'));
  readonly decline = (reason: string) => this.answer('declined', reason);
  private async answer(outcome: 'approved' | 'declined', reason = ''): Promise<PrimalDecision> {
    this.answers.push(outcome + reason);
    await new Promise((r) => setTimeout(r, 50));
    if (this.fail) throw new Error('down');
    return { outcome, by: 'Ada', at: new Date(), reason, ...this.reply };
  }
}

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
    return { host: fixture.componentInstance, root, settle, press };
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
    host.decision.set({ outcome: 'withdrawn', by: 'Desk', at: Date.now() });
    await settle();
    expect(root.querySelector('button')).toBeNull();
    expect(root.textContent).toContain('Withdrawn by Desk');
  });

  it('starts afresh when the step is asked again', async () => {
    const { host, root, settle, press } = await start();
    press('Decline Step');
    await settle();
    press('Decline Step');
    await settle(500);
    expect(host.decision()?.outcome).toBe('declined');
    host.decision.set(null);
    await settle();
    expect(root.querySelector('textarea')).toBeNull();
    expect(root.textContent).toContain('Send Reminders');
    expect(root.textContent).toContain('Desk asks for your approval');
  });

  const buttons = (root: HTMLElement) => [...root.querySelectorAll('button')].map((b) => b.textContent!.trim());

  it('drops an answer that arrives on another question', async () => {
    const { host, root, settle, press } = await start();
    press('Send Reminders');
    await settle();
    host.request.set('r2/2');
    host.action.set('Delete 2,300 customers');
    await settle(500);
    expect(host.decision()).toBeNull();
    expect(root.textContent).not.toContain('Approved');
    expect(buttons(root)).toEqual(['Send Reminders', 'Decline Step']);
    // Its own answer still counts, once it can be read.
    await settle(1100);
    press('Send Reminders');
    await settle(500);
    expect(root.textContent).toContain('Approved by Ada');
    expect(host.asked.map((a) => a.action)).toEqual(['Send 14 reminders', 'Delete 2,300 customers']);
  });

  it('leaves a decision and a half-typed reason with the question they were given to', async () => {
    const { host, root, settle, press } = await start();
    press('Decline Step');
    await settle();
    const reason = root.querySelector('textarea')!;
    reason.value = 'Call them';
    reason.dispatchEvent(new Event('input', { bubbles: true }));
    host.request.set('r2/2');
    await settle(1100);
    expect(root.querySelector('textarea')).toBeNull();
    press('Send Reminders');
    await settle(500);
    expect(root.textContent).toContain('Approved by Ada');
    host.request.set('r3/2');
    await settle();
    expect(host.decision()).toBeNull();
    expect(root.textContent).not.toContain('Approved');
    expect(buttons(root)).toHaveLength(2);
  });

  it("doesn't record an answer to a step that changed on the way, and says so", async () => {
    const { host, root, settle, press } = await start();
    press('Send Reminders');
    await settle();
    host.action.set('Send 1,400 reminders');
    await settle(500);
    expect(host.decision()).toBeNull();
    expect(root.textContent).toContain('This step has changed');
    expect(root.textContent).toContain('Your answer was to the step as it was before');
    expect(document.activeElement).toBe(root.querySelector('.pr-approval-action'));
  });

  it('asks again when the step changes after an answer given here, inside it too', async () => {
    const { host, root, settle, press } = await start();
    press('Send Reminders');
    await settle(500);
    expect(root.textContent).toContain('Approved by Ada');
    host.version.set('1,400 customers');
    await settle();
    expect(root.textContent).not.toContain('Approved');
    expect(host.decision()).toBeNull();
  });

  it("doesn't take a press for a step that changed a moment ago", async () => {
    const { host, root, settle, press } = await start();
    root.querySelector('button')!.focus();
    host.action.set('Send 1,400 reminders');
    await settle();
    expect(root.textContent).toContain('Read it again before you decide');
    press('Send Reminders');
    await settle(100);
    expect(host.answers).toEqual([]);
    await settle(1100);
    press('Send Reminders');
    await settle(500);
    expect(host.decision()?.outcome).toBe('approved');
  });

  it('keeps a decision the app gives, whatever the step says', async () => {
    const { host, root, settle } = await start();
    host.decision.set({ outcome: 'approved', by: 'Noa', at: Date.now() });
    host.action.set('Send 1,400 reminders');
    await settle();
    expect(root.textContent).toContain('Approved by Noa');
    expect(root.textContent).not.toContain('This step has changed');
  });

  it('never lets the approving button say nothing, or the opposite', async () => {
    const { host, root, settle } = await start();
    for (const label of ['', '  ', 'decline  step!', 'Keep Deciding', undefined]) {
      host.label.set(label);
      await settle();
      expect(buttons(root)[0]).toBe('Approve Step');
    }
  });

  it('shows a decision without a readable time, and none without an outcome', async () => {
    const { host, root, settle, press } = await start();
    host.decision.set({ outcome: 'approved', by: 'Ada', at: 'soon' });
    await settle();
    expect(root.textContent).toContain('Approved by Ada, time unknown');
    host.decision.set({ outcome: 'approved', by: 'Ada' } as PrimalDecision);
    await settle();
    expect(root.textContent).toContain('Approved by Ada, time unknown');
    host.decision.set(null);
    host.reply = { outcome: undefined };
    await settle();
    press('Send Reminders');
    await settle(500);
    expect(root.textContent).toContain("We couldn't confirm your answer");
  });
});
