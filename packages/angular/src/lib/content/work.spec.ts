import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_CONTENT } from '../content';

@Component({
  imports: [PRIMAL_CONTENT],
  template: `<ol class="pr-work"><li primalStep state="done">Read</li><li primalStep state="failed">Open</li><li primalStep state="waiting">Sign in</li></ol>`,
})
class Host {}

describe('PrimalStep', () => {
  it('writes out a state a mark alone could hide, and reads every one', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const steps = [...(fixture.nativeElement as HTMLElement).querySelectorAll('li')];
    expect(steps.map((li) => li.textContent!.trim())).toEqual(['Done: Read', 'Failed: Open', 'Waiting for a person: Sign in']);
    expect(steps.map((li) => li.querySelector('.pr-work-state') !== null)).toEqual([false, true, true]);
  });
});
