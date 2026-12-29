import type { PrimalPreferences } from '../preferences';

/** When something was decided, in the page's language: the time alone for today unless `whole`, "time unknown" for what can't be read. */
export function primalWhen(value: Date | string | number | null | undefined, preferences: PrimalPreferences, whole = false): string {
  const at = new Date(value ?? NaN);
  if (Number.isNaN(at.getTime())) return preferences.words().timeUnknown;
  const today = !whole && at.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(preferences.language().code, today ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }).format(at);
}
