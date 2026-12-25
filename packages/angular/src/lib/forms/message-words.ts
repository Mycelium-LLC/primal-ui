/** A native control Primal can validate: its own constraint validation is the source of truth. */
export type PrimalNativeControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * Turns a control's validity into a message that says what to do, in the person's words.
 * The label is the field's own, so the message names what is being asked for.
 */
export type PrimalMessages = (control: PrimalNativeControl, label: string) => string | null;

const lower = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);

/**
 * "Name" becomes "a name" when it is missing and "the name" after that, so a message fits a field
 * about anything: a person, a project, a note. A label that already says whose it is stays as it is.
 */
const owned = (label: string) => /^(your|the|a|an|my|our) /i.test(label);
const some = (label: string) => (owned(label) ? lower(label) : `${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${lower(label)}`);
const the = (label: string) => (owned(label) ? lower(label) : `the ${lower(label)}`);

/** A label that asks ("What should we improve?") can't be named inside a sentence, so its message stands on its own. */
const asks = (label: string) => /[?？]\s*$/.test(label);

/** A date or time limit as people write it, not as the attribute holds it. Null for a plain number. */
const day = (el: HTMLInputElement, value: string, locale?: string): string | null => {
  if (el.type === 'date') return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00Z`));
  if (el.type === 'datetime-local') return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(`${value}Z`));
  if (el.type === 'month') return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}-01T00:00Z`));
  return el.type === 'time' || el.type === 'week' ? value : null;
};

/** A required answer made only of spaces, turned away by pattern=".*\S.*", is a missing answer, not a badly written one. */
const blank = (el: PrimalNativeControl) => el.validity.patternMismatch && el.required && !el.value.trim();

/** Primal's English messages: what happened, and what to type. */
export const primalEnglishMessages: PrimalMessages = (el, label) => {
  const v = el.validity;
  if (v.valid) return null;
  const type = el instanceof HTMLInputElement ? el.type : el.tagName.toLowerCase();
  const input = el instanceof HTMLInputElement ? el : null;
  if (v.valueMissing || blank(el)) {
    if (type === 'checkbox') return 'Check this box to continue.';
    if (type === 'radio') return 'Choose one of the options.';
    if (asks(label)) return 'Answer this question.';
    if (type === 'select' || type === 'file' || type === 'color') return `Choose ${some(label)}.`;
    return `Enter ${some(label)}.`;
  }
  if (v.badInput && asks(label)) return type === 'number' ? 'Enter a number, using digits only.' : 'Finish this answer.';
  if (v.badInput) return type === 'number' ? 'Enter a number, using digits only.' : `Enter ${the(label)} in full.`;
  if (v.typeMismatch) {
    if (type === 'email') return 'Enter an email address like name@example.com.';
    if (type === 'url') return 'Enter a web address that starts with https://.';
  }
  if (v.tooShort && input) return `Use at least ${input.minLength} characters. You've used ${input.value.length}.`;
  if (v.tooLong && input) return `Use at most ${input.maxLength} characters.`;
  if (v.rangeUnderflow && input) {
    const from = day(input, input.min, 'en');
    return from ? `Choose ${from} or later.` : `Enter ${input.min} or more.`;
  }
  if (v.rangeOverflow && input) {
    const to = day(input, input.max, 'en');
    return to ? `Choose ${to} or earlier.` : `Enter ${input.max} or less.`;
  }
  if (v.stepMismatch && input) return input.step === '1' || !input.step ? 'Enter a whole number.' : `Use steps of ${input.step}.`;
  if (v.patternMismatch) return el.title || (asks(label) ? 'Use the format shown.' : `Enter ${the(label)} in the format shown.`);
  if (v.customError) return el.validationMessage;
  return asks(label) ? 'Check this answer.' : `Check ${the(label)}.`;
};

/** Primal's Hebrew messages, written in Hebrew. The label stands apart, so no sentence has to agree with it. */
export const primalHebrewMessages: PrimalMessages = (el, label) => {
  const v = el.validity;
  if (v.valid) return null;
  const type = el instanceof HTMLInputElement ? el.type : el.tagName.toLowerCase();
  const input = el instanceof HTMLInputElement ? el : null;
  const about = (words: string) => (asks(label) || !label ? `${words}.` : `${words}: ${label}.`);
  if (v.valueMissing || blank(el)) {
    if (type === 'checkbox') return 'כדי להמשיך צריך לסמן את התיבה.';
    if (type === 'radio') return 'יש לבחור אחת מהאפשרויות.';
    if (asks(label)) return 'צריך לענות על השאלה.';
    if (type === 'select' || type === 'file' || type === 'color') return about('צריך לבחור');
    return about('צריך למלא');
  }
  if (v.badInput) return type === 'number' ? 'יש להקליד מספר, בספרות בלבד.' : about('צריך להשלים');
  if (v.typeMismatch) {
    if (type === 'email') return 'יש להקליד כתובת אימייל, כמו name@example.com.';
    if (type === 'url') return 'יש להקליד כתובת אתר שמתחילה ב־https://.';
  }
  if (v.tooShort && input) return `צריך לפחות ${input.minLength} תווים. הוקלדו ${input.value.length}.`;
  if (v.tooLong && input) return `אפשר עד ${input.maxLength} תווים.`;
  if (v.rangeUnderflow && input) {
    const from = day(input, input.min, 'he');
    return from ? `התאריך או השעה המוקדמים ביותר: ${from}.` : `המספר הקטן ביותר האפשרי: ${input.min}.`;
  }
  if (v.rangeOverflow && input) {
    const to = day(input, input.max, 'he');
    return to ? `התאריך או השעה המאוחרים ביותר: ${to}.` : `המספר הגדול ביותר האפשרי: ${input.max}.`;
  }
  if (v.stepMismatch && input) return input.step === '1' || !input.step ? 'יש להקליד מספר שלם.' : `אפשר להתקדם בקפיצות של ${input.step}.`;
  if (v.patternMismatch) return el.title || about('יש להקליד לפי המבנה המבוקש');
  if (v.customError) return el.validationMessage;
  return about('כדאי לבדוק');
};
