// An agent's run, with the step that waits for a person. One run at its own address, so the link in a
// message opens it, before or after it was decided:
//   { path: 'runs/:id', component: RunPage },   // the router needs withComponentInputBinding()
// And your own data: { provide: Runs, useClass: YourRuns }
import { Component, Signal, computed, inject, input, signal } from '@angular/core';
import { PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK, PrimalAsked, PrimalDecision, PrimalFact, PrimalStepState } from '@myceliumllc/primal-angular';

export interface RunStep {
  readonly id: string;
  readonly state: PrimalStepState;
  readonly words: string;
  /** Only on a step that asks a person. It stays after the answer, as the record. */
  readonly ask?: {
    /** The question's own id. When the step comes to ask for something else, it is a new question with a new id. */
    readonly id: string;
    /** What kind of step it is. The page words the approving button by it, so the agent can't. */
    readonly kind: string;
    readonly action: string;
    readonly facts: readonly PrimalFact[];
    /** How it can be undone, or null when it can't. */
    readonly undo: string | null;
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
 * What the page needs from your app. On your server:
 * - Check who may decide.
 * - Keep each answer with its `asked`, and hand both back, here and in the run's data.
 * - Decide a question once. Asked again, hand back the first decision, with the `asked` it was given to.
 * - Refuse an answer whose `asked` isn't what the question says now.
 */
export abstract class Runs {
  /** Undefined until the first answer arrives, null when there is no such run. Keep it current: steps move while the page is open. */
  abstract run(id: string): Signal<Run | null | undefined>;
  /**
   * Each resolves with the decision your server recorded, and rejects when it wasn't recorded or you can't tell. Save it in the run before you
   * hand it back, so the question stays decided when someone leaves the page and returns.
   */
  abstract approve(asked: PrimalAsked): Promise<PrimalDecision>;
  abstract decline(reason: string, asked: PrimalAsked): Promise<PrimalDecision>;
}

@Component({
  selector: 'app-run',
  imports: [PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK],
  template: `
    @if (run(); as current) {
      <!-- Another run is another page: nothing of the last one stays on it. -->
      @for (r of [current]; track r.id) {
        <h1>{{ r.goal }}</h1>
        <p>{{ status() }}</p>
        <ol class="pr-work">
          @for (step of r.steps; track step.id) {
            <li primalStep [state]="step.state">
              {{ step.words }}
              @if (step.ask; as ask) {
                <primal-approval [request]="ask.id" [agent]="r.agent" [action]="ask.action" [facts]="ask.facts" [undo]="ask.undo"
                  [approveLabel]="labels[ask.kind]" [decision]="ask.decision" (decisionChange)="answered.set($event.asked.request)"
                  [approve]="approve" [decline]="decline" />
              }
            </li>
          }
        </ol>
      }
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
  /** The question answered here last, until your data has the answer. */
  protected readonly answered = signal<string | null>(null);

  protected readonly status = computed(() => {
    const { agent, steps } = this.run()!;
    const open = steps.find((step) => step.state === 'waiting' && !step.ask?.decision);
    if (open) return open.ask && open.ask.id === this.answered() ? `${agent} has the answer.` : `${agent} is waiting for an answer.`;
    if (steps.some((step) => step.state === 'now')) return `${agent} is working on this.`;
    if (steps.some((step) => step.state === 'failed')) return `${agent} stopped: a step failed.`;
    return steps.every((step) => step.state === 'done' || step.state === 'skipped') ? `${agent} has finished.` : `${agent} isn't working on this right now.`;
  });

  protected readonly approve = (asked: PrimalAsked) => this.runs.approve(asked);
  protected readonly decline = (reason: string, asked: PrimalAsked) => this.runs.decline(reason, asked);
}
