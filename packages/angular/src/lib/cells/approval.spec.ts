import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_CELLS } from '../cells';
import { PrimalDecision } from './approval';

@Component({
  imports: [PRIMAL_CELLS],
  template: `
    <primal-approval agent="Desk" action="Send 14 reminders" [undo]="undo()" approveLabel="Send Reminders" [approve]="approve" [decline]="decline" [(decision)]="decision">
      <p>To 14 customers</p>
    </primal-approval>
  `,
})
class Host {
  readonly undo = signal<string | null>(null);
  readonly decision = signal<PrimalDecision | null>(null);
  answers: string[] = [];
  fail = false;
  readonly approve = () => this.answer('approved');
  readonly decline = (reason: string) => this.answer('declined', reason);
  private async answer(outcome: 'approved' | 'declined', reason = ''): Promise<PrimalDecision> {
    this.answers.push(outcome + reason);
    await new Promise((r) => setTimeout(r, 50));
    if (this.fail) throw new Error('down');
    return { outcome, by: 'Ada', at: new Date(), reason };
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
    expect(root.textContent).toContain("Your answer wasn't sent");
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
});
