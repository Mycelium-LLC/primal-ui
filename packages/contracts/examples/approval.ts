// An agent's run, with the step that waits for a person. One run at its own address, so the link in a
// message opens it, before or after it was decided:
//   { path: 'runs/:id', component: RunPage },   // the router needs withComponentInputBinding()
// And your own data: { provide: Runs, useClass: YourRuns }
import { Component, Signal, computed, inject, input, linkedSignal } from '@angular/core';
import { PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK, PrimalAsked, PrimalDecision, PrimalStepState } from '@mycelium-llc/primal-angular';

export interface RunStep {
  readonly id: string;
  readonly state: PrimalStepState;
  readonly words: string;
  /** Only on a step that asks a person. It stays after the answer, as the record. */
  readonly ask?: {
    /** What kind of step it is. The page words the approving button by it, so the agent can't. */
    readonly kind: string;
    readonly action: string;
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

/** The approving button for each kind of step your agents take. A kind that isn't here gets "Approve Step". */
const APPROVE: Readonly<Record<string, string>> = {
  'send-reminders': 'Send Reminders',
  'delete-customers': 'Delete Customers',
};

/**
 * What the page needs from your app. Your server checks who may decide, and lets a step be decided once:
 * asked again, it hands back the first decision. `asked` is what the person was looking at. Refuse the
 * answer when the step no longer reads that way.
 */
export abstract class Runs {
  /** Undefined until the first answer arrives, null when there is no such run. Keep it current: steps move while the page is open. */
  abstract run(id: string): Signal<Run | null | undefined>;
  /** Each resolves with the decision your server recorded, and rejects when it wasn't recorded or you can't tell. */
  abstract approve(run: string, step: string, asked: PrimalAsked): Promise<PrimalDecision>;
  abstract decline(run: string, step: string, reason: string, asked: PrimalAsked): Promise<PrimalDecision>;
}

@Component({
  selector: 'app-run',
  imports: [PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK],
  template: `
    @if (run(); as r) {
      <h1>{{ r.goal }}</h1>
      <p>{{ status() }}</p>
      <ol class="pr-work">
        @for (step of r.steps; track step.id) {
          <li primalStep [state]="step.state">
            {{ step.words }}
            @if (step.ask; as ask) {
              <primal-approval [request]="r.id + '/' + step.id" [version]="version(ask.facts)" [agent]="r.agent" [action]="ask.action"
                [undo]="ask.undo" [approveLabel]="labels[ask.kind]" [decision]="ask.decision" (decisionChange)="answered.set($event)"
                [approve]="approve(r.id, step.id)" [decline]="decline(r.id, step.id)">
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

  protected readonly labels = APPROVE;
  /** The answer given here, until your data has it. Another run starts without one. */
  protected readonly answered = linkedSignal<string, PrimalDecision | null>({ source: this.id, computation: () => null });

  protected readonly status = computed(() => {
    const { agent, steps } = this.run()!;
    const open = steps.find((step) => step.state === 'waiting' && !step.ask?.decision);
    if (open) return this.answered() ? `${agent} has the answer.` : `${agent} is waiting for an answer.`;
    if (steps.some((step) => step.state === 'now')) return `${agent} is working on this.`;
    if (steps.some((step) => step.state === 'failed')) return `${agent} stopped: a step failed.`;
    return steps.every((step) => step.state === 'done' || step.state === 'skipped') ? `${agent} has finished.` : `${agent} isn't working on this right now.`;
  });

  /** Changes with the facts, so an answer given to the old ones doesn't count for the new. */
  protected version(facts: readonly { readonly name: string; readonly value: string }[]) {
    return JSON.stringify(facts);
  }

  protected approve(run: string, step: string) {
    return (asked: PrimalAsked) => this.runs.approve(run, step, asked);
  }

  protected decline(run: string, step: string) {
    return (reason: string, asked: PrimalAsked) => this.runs.decline(run, step, reason, asked);
  }
}
