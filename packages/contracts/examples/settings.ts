// Each section at its own address, so "Notifications" can be linked to. The section comes from the
// address, so the router needs withComponentInputBinding():
//   { path: 'settings', pathMatch: 'full', redirectTo: 'settings/profile' },
//   { path: 'settings/:section', component: SettingsPage },
// And your own data: { provide: SettingsStore, useClass: YourSettingsStore }
import { Component, Signal, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  PRIMAL_ACTIONS,
  PRIMAL_FEEDBACK,
  PRIMAL_FORMS,
  PrimalConfirm,
  PrimalPreferences,
  PrimalTheme,
} from '@mycelium-llc/primal-angular';

export type Notice = 'reports' | 'comments' | 'summary';

/** What the page needs from your app. Each promise throws when the change wasn't saved. */
export abstract class SettingsStore {
  abstract readonly profile: Signal<{ name: string; email: string }>;
  abstract readonly notices: Signal<Record<Notice, boolean>>;
  abstract saveProfile(profile: { name: string; email: string }): Promise<void>;
  abstract saveNotice(notice: Notice, on: boolean): Promise<void>;
  /** Primal shows the theme; your app keeps it, and sets PrimalPreferences.theme from it when it starts. */
  abstract saveTheme(theme: PrimalTheme): void;
  abstract deleteAccount(): Promise<void>;
}

const SECTIONS = [
  { slug: 'profile', title: 'Profile' },
  { slug: 'notifications', title: 'Notifications' },
  { slug: 'appearance', title: 'Appearance' },
  { slug: 'account', title: 'Account' },
];

@Component({
  selector: 'app-settings',
  imports: [PRIMAL_FORMS, PRIMAL_ACTIONS, PRIMAL_FEEDBACK, RouterLink],
  template: `
    <h1>Settings</h1>
    <div class="pr-settings">
      <nav aria-label="Settings">
        <ul class="pr-nav-list">
          @for (s of sections; track s.slug) {
            <li><a [routerLink]="['/settings', s.slug]" [attr.aria-current]="s === current() ? 'page' : null">{{ s.title }}</a></li>
          }
        </ul>
      </nav>

      <section aria-labelledby="section-title">
        <h2 id="section-title">{{ current().title }}</h2>
        @switch (current().slug) {
          @case ('profile') {
            <!-- Several fields: one form, saved with its button, which says "Saved". -->
            <form #form primalForm>
              @if (profileFailed()) {
                <primal-alert tone="danger" title="Your changes weren't saved" [live]="true">
                  <p>What you typed is still here. Try again in a moment.</p>
                </primal-alert>
              }
              <primal-field label="Your name">
                <input primalControl name="name" autocomplete="name" required pattern=".*\\S.*" [value]="store.profile().name" />
              </primal-field>
              <primal-field label="Email" description="Where receipts and sign-in links go.">
                <input primalControl type="email" name="email" autocomplete="email" required [value]="store.profile().email" />
              </primal-field>
              <div class="pr-form-actions">
                <button primalButton type="submit" emphasis="primary" [run]="saveProfile(form)">Save Changes</button>
              </div>
            </form>
          }
          @case ('notifications') {
            <!-- A switch saves at once: its move is the answer. Only a failure speaks, and moves it back. -->
            <div class="pr-stack">
              @for (n of notices; track n.key) {
                <primal-field [label]="n.label" [description]="n.description">
                  <input #toggle type="checkbox" role="switch" [checked]="store.notices()[n.key]" (change)="saveNotice(n.key, toggle)"
                    [primalControl]="unsaved() === n.key ? 'This wasn’t saved. Try again in a moment.' : null" />
                </primal-field>
              }
            </div>
          }
          @case ('appearance') {
            <primal-field-group legend="Theme" [cards]="true">
              @for (t of themes; track t.value) {
                <primal-field [label]="t.label" [description]="t.description">
                  <input primalControl type="radio" name="theme" [value]="t.value" [checked]="preferences.theme() === t.value"
                    (change)="chooseTheme(t.value)" />
                </primal-field>
              }
            </primal-field-group>
          }
          @case ('account') {
            <!-- What can't be undone sits last, apart, and is asked once. -->
            <h3>Delete your account</h3>
            <p>Your reports and settings go with it, for good.</p>
            @if (deleteFailed()) {
              <primal-alert tone="danger" title="Your account wasn't deleted" [live]="true">
                <p>Everything is still here. Try again in a moment.</p>
              </primal-alert>
            }
            <button primalButton type="button" kind="destructive" (click)="deleteAccount()">Delete Account</button>
          }
        }
      </section>
    </div>
  `,
})
export class SettingsPage {
  protected readonly store = inject(SettingsStore);
  protected readonly preferences = inject(PrimalPreferences);
  private readonly confirm = inject(PrimalConfirm);
  private readonly router = inject(Router);

  /** From the address. One that doesn't exist shows the first. */
  readonly section = input<string>();
  protected readonly sections = SECTIONS;
  protected readonly current = computed(() => SECTIONS.find((s) => s.slug === this.section()) ?? SECTIONS[0]);

  protected readonly profileFailed = signal(false);
  protected saveProfile(form: HTMLFormElement) {
    return async () => {
      this.profileFailed.set(false);
      const answers = new FormData(form);
      try {
        await this.store.saveProfile({ name: String(answers.get('name')).trim(), email: String(answers.get('email')).trim() });
        return 'Saved';
      } catch {
        this.profileFailed.set(true);
        return;
      }
    };
  }

  protected readonly notices: { key: Notice; label: string; description: string }[] = [
    { key: 'reports', label: 'When a report is ready', description: 'Reports you made or follow.' },
    { key: 'comments', label: 'When someone comments', description: 'Only on reports you own.' },
    { key: 'summary', label: 'A weekly summary', description: 'Mondays at 09:00.' },
  ];
  protected readonly unsaved = signal<Notice | null>(null);
  protected async saveNotice(notice: Notice, toggle: HTMLInputElement): Promise<void> {
    this.unsaved.set(null);
    try {
      await this.store.saveNotice(notice, toggle.checked);
      if (this.unsaved() === notice) this.unsaved.set(null);
    } catch {
      // Back to what is saved, however many times it was pressed meanwhile.
      toggle.checked = this.store.notices()[notice];
      this.unsaved.set(notice);
    }
  }

  protected readonly themes: { value: PrimalTheme; label: string; description: string }[] = [
    { value: 'system', label: 'Follow the system', description: 'Light or dark, as your device says.' },
    { value: 'light', label: 'Light', description: 'Ink on white, always.' },
    { value: 'dark', label: 'Dark', description: 'White on ink, always.' },
  ];

  protected chooseTheme(theme: PrimalTheme): void {
    this.preferences.theme.set(theme);
    this.store.saveTheme(theme);
  }

  protected readonly deleteFailed = signal(false);
  protected async deleteAccount(): Promise<void> {
    this.deleteFailed.set(false);
    const yes = await this.confirm.ask({
      title: 'Delete your account for good?',
      body: 'Your reports and settings go with it. This can’t be undone.',
      confirm: 'Delete Account',
      cancel: 'Keep Account',
      kind: 'destructive',
    });
    if (!yes) return;
    try {
      await this.store.deleteAccount();
      await this.router.navigateByUrl('/');
    } catch {
      this.deleteFailed.set(true);
    }
  }
}
