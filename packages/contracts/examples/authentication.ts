// The three places, each at its own address:
//   { path: 'sign-in', component: SignIn },
//   { path: 'sign-up', component: SignUp },
//   { path: 'reset', component: ResetPassword },
// And your own way in: { provide: Accounts, useClass: YourAccounts }
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_FEEDBACK, PRIMAL_FORMS } from '@mycelium-llc/primal-angular';

/** What the pages need from your server. */
export abstract class Accounts {
  /** False when the email and password don't match. Throws when the server can't be reached. */
  abstract signIn(email: string, password: string): Promise<boolean>;
  abstract signUp(name: string, email: string, password: string): Promise<void>;
  abstract sendReset(email: string): Promise<void>;
  /** The email typed at sign-in, carried to the reset so it isn't typed twice. */
  readonly typedEmail = signal('');
}

@Component({
  selector: 'app-sign-in',
  imports: [PRIMAL_FORMS, PRIMAL_ACTIONS, PRIMAL_FEEDBACK, RouterLink],
  template: `
    <main class="pr-auth">
      <p class="pr-auth-brand">Your product</p>
      <h1>Sign in</h1>
      @if (problem() === 'mismatch') {
        <primal-alert tone="danger" title="That email and password don't match" [live]="true">
          <p>Check them and try again, or <a routerLink="/reset">reset your password</a>.</p>
        </primal-alert>
      } @else if (problem() === 'offline') {
        <primal-alert tone="danger" title="We couldn't sign you in" [live]="true">
          <p>What you typed is still here. Try again in a moment.</p>
        </primal-alert>
      }
      <form primalForm>
        <primal-field label="Email">
          <input #email primalControl type="email" name="email" autocomplete="username" required
            [value]="accounts.typedEmail()" (input)="accounts.typedEmail.set(email.value)" />
        </primal-field>
        <primal-field label="Password">
          <input #password primalControl [type]="shown() ? 'text' : 'password'" name="password" autocomplete="current-password" required />
        </primal-field>
        <div class="pr-inline" data-gap="component">
          <primal-field label="Show password">
            <input primalControl type="checkbox" [checked]="shown()" (change)="shown.set(!shown())" />
          </primal-field>
          <a class="pr-push" routerLink="/reset">Forgot your password?</a>
        </div>
        <button primalButton type="submit" emphasis="primary" [run]="signIn(email, password)">Sign In</button>
      </form>
      <p class="pr-auth-switch">New here? <a routerLink="/sign-up">Create an account</a></p>
    </main>
  `,
})
export class SignIn {
  protected readonly accounts = inject(Accounts);
  private readonly router = inject(Router);
  protected readonly shown = signal(false);
  protected readonly problem = signal<'mismatch' | 'offline' | null>(null);

  /** [run] on a submit button waits for a valid form, and keeps the button busy until this ends. */
  protected signIn(email: HTMLInputElement, password: HTMLInputElement) {
    return async () => {
      this.problem.set(null);
      try {
        if (await this.accounts.signIn(email.value.trim(), password.value)) {
          await this.router.navigateByUrl('/');
          return;
        }
        this.problem.set('mismatch');
        password.focus();
        password.select();
      } catch {
        this.problem.set('offline');
      }
    };
  }
}

@Component({
  selector: 'app-sign-up',
  imports: [PRIMAL_FORMS, PRIMAL_ACTIONS, PRIMAL_FEEDBACK, RouterLink],
  template: `
    <main class="pr-auth">
      <p class="pr-auth-brand">Your product</p>
      @if (sentTo(); as address) {
        <h1>Check your inbox</h1>
        <p role="status">We sent a link to <strong>{{ address }}</strong>. Open it to finish making your account.</p>
        <button primalButton type="button" emphasis="quiet" (click)="sentTo.set(null)">Use Another Address</button>
      } @else {
        <h1>Create your account</h1>
        @if (failed()) {
          <primal-alert tone="danger" title="We couldn't create your account" [live]="true">
            <p>What you typed is still here. Try again in a moment.</p>
          </primal-alert>
        }
        <form #form primalForm>
          <primal-field label="Your name"><input primalControl name="name" autocomplete="name" required /></primal-field>
          <primal-field label="Email"><input primalControl type="email" name="email" autocomplete="email" required /></primal-field>
          <primal-field label="Password" description="At least 12 characters. A sentence works well.">
            <input primalControl type="password" name="password" autocomplete="new-password" minlength="12" required />
          </primal-field>
          <button primalButton type="submit" emphasis="primary" kind="constructive" [run]="signUp(form)">Create Account</button>
        </form>
      }
      <p class="pr-auth-switch">Have an account? <a routerLink="/sign-in">Sign in</a></p>
    </main>
  `,
})
export class SignUp {
  private readonly accounts = inject(Accounts);
  protected readonly sentTo = signal<string | null>(null);
  protected readonly failed = signal(false);

  protected signUp(form: HTMLFormElement) {
    return async () => {
      this.failed.set(false);
      const answers = new FormData(form);
      const email = String(answers.get('email')).trim();
      try {
        await this.accounts.signUp(String(answers.get('name')).trim(), email, String(answers.get('password')));
        this.sentTo.set(email);
      } catch {
        this.failed.set(true);
      }
    };
  }
}

@Component({
  selector: 'app-reset-password',
  imports: [PRIMAL_FORMS, PRIMAL_ACTIONS, PRIMAL_FEEDBACK, RouterLink],
  template: `
    <main class="pr-auth">
      <p class="pr-auth-brand">Your product</p>
      @if (sentTo(); as address) {
        <h1>Check your inbox</h1>
        <!-- "If": the page never says whether an account exists. -->
        <p role="status">If an account uses <strong>{{ address }}</strong>, a link to set a new password is on its way.</p>
      } @else {
        <h1>Reset your password</h1>
        @if (failed()) {
          <primal-alert tone="danger" title="We couldn't send the link" [live]="true">
            <p>Your email is still here. Try again in a moment.</p>
          </primal-alert>
        }
        <form primalForm>
          <primal-field label="Email" description="The one you sign in with.">
            <input #email primalControl type="email" name="email" autocomplete="username" required [value]="accounts.typedEmail()" />
          </primal-field>
          <button primalButton type="submit" emphasis="primary" [run]="send(email)">Send Reset Link</button>
        </form>
      }
      <p class="pr-auth-switch"><a routerLink="/sign-in">Back to sign in</a></p>
    </main>
  `,
})
export class ResetPassword {
  protected readonly accounts = inject(Accounts);
  protected readonly sentTo = signal<string | null>(null);
  protected readonly failed = signal(false);

  protected send(email: HTMLInputElement) {
    return async () => {
      this.failed.set(false);
      try {
        await this.accounts.sendReset(email.value.trim());
        this.sentTo.set(email.value.trim());
      } catch {
        this.failed.set(true);
      }
    };
  }
}
