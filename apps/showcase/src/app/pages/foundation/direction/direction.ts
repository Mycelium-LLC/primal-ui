import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_FORMS, PrimalPreferences, primalEnglish, primalHebrew } from '@mycelium-llc/primal-angular';

// The sample form's own words, in both languages: an app's text is the app's to write.
const ENGLISH = { form: 'Invite', name: 'Full name', email: 'Email', seats: 'Seats', note: 'Note', send: 'Send Invite', sent: 'Invite sent.' };
const HEBREW: typeof ENGLISH = { form: 'הזמנה', name: 'שם מלא', email: 'אימייל', seats: 'מספר מקומות', note: 'הערה', send: 'שליחת הזמנה', sent: 'ההזמנה נשלחה.' };

@Component({
  selector: 'pr-foundation-direction-page',
  imports: [PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_FORMS],
  templateUrl: './direction.html',
  styleUrl: './direction.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoundationDirectionPage {
  private readonly prefs = inject(PrimalPreferences);
  protected readonly hebrew = computed(() => this.prefs.language() === primalHebrew);
  protected readonly t = computed(() => (this.hebrew() ? HEBREW : ENGLISH));
  protected readonly sent = signal(false);

  constructor() {
    // The rest of the showcase is written in English, so leaving this page goes back to it.
    inject(DestroyRef).onDestroy(() => this.hebrew() && this.prefs.speak(primalEnglish));
  }

  protected toggle(): void {
    this.sent.set(false);
    this.prefs.speak(this.hebrew() ? primalEnglish : primalHebrew);
  }

  protected readonly speak = `import { inject } from '@angular/core';
import { PrimalPreferences, primalHebrew } from '@mycelium-llc/primal-angular';

export class App {
  constructor() {
    inject(PrimalPreferences).speak(primalHebrew); // the words, lang="he" and dir="rtl"
  }
}`;

  protected readonly mixed = `<p>הקובץ <bdi>report-v2.pdf</bdi> נשלח אל <bdi>Ada Shapiro</bdi>, בשעה <bdi>14:30</bdi>.</p>`;
}
