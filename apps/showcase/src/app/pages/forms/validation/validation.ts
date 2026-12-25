import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIMAL_CONTENT, PRIMAL_FORMS, PRIMAL_TABLES } from '@mycelium-llc/primal-angular';

@Component({
  selector: 'pr-forms-validation-page',
  imports: [PRIMAL_CONTENT, PRIMAL_TABLES, PRIMAL_FORMS, RouterLink],
  templateUrl: './validation.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormsValidationPage {
  protected readonly done = signal(false);
  protected readonly messages: [string, string][] = [
    ['Nothing entered', 'Enter an email.'],
    ['Not an email address', 'Enter an email address like name@example.com.'],
    ['Too short', "Use at least 12 characters. You've used 7."],
    ['Below the minimum', 'Enter 18 or more.'],
    ['Not a number', 'Enter a number, using digits only.'],
    ['Wrong format', "The control's title, or: Enter the invite code in the format shown."],
    ['A date before the first allowed', 'Choose December 25, 2026 or later.'],
    ['A label that is a question', 'Answer this question.'],
    ['A required box not checked', 'Check this box to continue.'],
    ['No option chosen', 'Choose one of the options.'],
  ];

  protected readonly reading = `@Component({
  imports: [PRIMAL_FORMS, PRIMAL_ACTIONS],
  template: \`
    <form primalForm (validSubmit)="send($event)">
      <primal-field label="Email">
        <input primalControl type="email" name="email" autocomplete="email" required />
      </primal-field>
      <button primalButton type="submit" emphasis="primary">Send Invite</button>
    </form>
  \`,
})
export class Invite {
  protected send(event: SubmitEvent): void {
    const answers = new FormData(event.target as HTMLFormElement);
    this.api.invite(String(answers.get('email')));
  }
}`;
}
