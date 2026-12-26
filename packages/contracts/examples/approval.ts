// An agent's run, with the step that waits for a person. One run at its own address, so the link in a
// message opens it, before or after it was decided:
//   { path: 'runs/:id', component: RunPage },   // the router needs withComponentInputBinding()
// And your own data: { provide: Runs, useClass: YourRuns }
import { Component, Signal, computed, inject, input } from '@angular/core';
import { PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK, PrimalDecision, PrimalStepState } from '@mycelium-llc/primal-angular';

export interface RunStep {
  readonly id: string;
  readonly state: PrimalStepState;
  readonly words: string;
  /** Only on a step that asks a person. It stays after the answer, as the record. */
  readonly ask?: {
    readonly action: string;
    readonly approveLabel: string;
    /** How it can be undone, or null when it can't. */
    readonly undo: string | null;
    readonly facts: readonly { readonly name: string; readonly value: string }[];
    readonly decision: PrimalDecision | null;
  };
}

export interface Run {
  readonly id: string;
  readonly agent: string;
  readonly goal: string;
  readonly steps: readonly RunStep[];
}

/** What the page needs from your app. Your server checks who may decide, and lets a step be decided once. */
export abstract class Runs {
  /** Undefined until the first answer arrives, null when there is no such run. Keep it current: steps move while the page is open. */
  abstract run(id: string): Signal<Run | null | undefined>;
  /** Each resolves with the decision your server recorded, and rejects when it wasn't recorded. */
  abstract approve(run: string, step: string): Promise<PrimalDecision>;
  abstract decline(run: string, step: string, reason: string): Promise<PrimalDecision>;
}

@Component({
  selector: 'app-run',
  imports: [PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK],
  template: `
    @if (run(); as r) {
      <h1>{{ r.goal }}</h1>
      <p>{{ r.agent }} is working on this.</p>
      <ol class="pr-work">
        @for (step of r.steps; track step.id) {
          <li primalStep [state]="step.state">
            {{ step.words }}
            @if (step.ask; as ask) {
              <primal-approval [agent]="r.agent" [action]="ask.action" [undo]="ask.undo" [approveLabel]="ask.approveLabel"
                [decision]="ask.decision" [approve]="approve(r.id, step.id)" [decline]="decline(r.id, step.id)">
                <dl class="pr-details">
                  @for (fact of ask.facts; track fact.name) {
                    <dt>{{ fact.name }}</dt>
                    <dd>{{ fact.value }}</dd>
                  }
                </dl>
              </primal-approval>
            }
          </li>
        }
      </ol>
    } @else if (run() === null) {
      <primal-empty title="This run isn't here" reason="It may have been deleted, or the link has a typo." />
    } @else {
      <div class="pr-stack" role="group" aria-busy="true" aria-label="Loading the run">
        <primal-skeleton shape="text" />
        <primal-skeleton shape="text" />
        <primal-skeleton shape="text" />
      </div>
    }
  `,
})
export class RunPage {
  private readonly runs = inject(Runs);
  readonly id = input.required<string>();
  private readonly source = computed(() => this.runs.run(this.id()));
  protected readonly run = computed(() => this.source()());

  protected approve(run: string, step: string) {
    return () => this.runs.approve(run, step);
  }

  protected decline(run: string, step: string) {
    return (reason: string) => this.runs.decline(run, step, reason);
  }
}
