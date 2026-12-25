import { InjectionToken, inject } from '@angular/core';
import { PrimalPreferences } from '../preferences';
import { PrimalMessages } from './message-words';

export * from './message-words';

/** The messages follow PrimalPreferences.speak(). To word them yourself, provide your own: { provide: PRIMAL_MESSAGES, useValue: fn }. */
export const PRIMAL_MESSAGES = new InjectionToken<PrimalMessages>('PRIMAL_MESSAGES', {
  providedIn: 'root',
  factory: () => {
    const preferences = inject(PrimalPreferences);
    return (control, label) => preferences.language().messages(control, label);
  },
});
