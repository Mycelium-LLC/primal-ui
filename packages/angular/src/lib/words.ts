import type { PrimalStepState } from './content/work';
import { primalEnglishMessages, primalHebrewMessages, PrimalMessages } from './forms/message-words';

/** Every word a part says on its own, seen or read aloud. The words you give a part's input win over these. */
export interface PrimalWords {
  /** After the label of a field that may be left empty. */
  readonly optional: string;
  /** Read before a field's message. */
  readonly error: string;
  readonly loading: string;
  readonly closeDialog: string;
  readonly closeMessage: string;
  /** The name of the place where toasts appear. */
  readonly notifications: string;
  readonly newTab: string;
  readonly pages: string;
  readonly page: (n: number) => string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly decrease: (label: string) => string;
  readonly increase: (label: string) => string;
  /** When a number has no label. */
  readonly value: string;
  readonly dragFiles: string;
  readonly chooseFiles: string;
  readonly dropFiles: string;
  readonly chosenFiles: string;
  readonly removeFile: (name: string) => string;
  readonly removedFile: (name: string) => string;
  readonly addedFiles: (names: readonly string[]) => string;
  readonly refusedFiles: (names: readonly string[]) => string;
  readonly copyCode: string;
  readonly copied: string;
  readonly code: (language: string) => string;
  readonly codeLanguage: string;
  /** An avatar that stands for an agent: "Desk, agent". */
  readonly agent: (name: string) => string;
  /** Read when an autocomplete's list opens or narrows. */
  readonly options: (count: number) => string;
  readonly nothingMatches: (query: string) => string;
  readonly tryOtherWords: string;
  readonly clearSearch: string;
  readonly searchFailed: string;
  readonly searchFailedHelp: string;
  readonly tryAgain: string;
  readonly popular: string;
  readonly results: (count: number, query: string) => string;
  readonly chooseFromList: string;
  readonly sorted: (column: string, direction: 'ascending' | 'descending') => string;
  readonly originalOrder: string;
  /** Over a step an agent asks about: "Desk asks for your approval". */
  readonly asksApproval: (agent: string) => string;
  /** The same, once it is settled. */
  readonly askedApproval: (agent: string) => string;
  readonly canUndo: (how: string) => string;
  readonly cannotUndo: string;
  /** The approving button, when the app gives it no words of its own. */
  readonly approve: string;
  readonly decline: string;
  /** The question a person may answer when they decline. */
  readonly declineReason: (agent: string) => string;
  readonly keepDeciding: string;
  readonly approvedBy: (person: string, when: string) => string;
  readonly declinedBy: (person: string, when: string) => string;
  readonly withdrawn: (agent: string, when: string) => string;
  /** In place of when, on a decision without a readable time. */
  readonly timeUnknown: string;
  /** The answer was sent, and nothing came back to say that it arrived. */
  readonly decisionFailed: string;
  readonly decisionFailedHelp: string;
  /** What an open step asks for has changed. */
  readonly stepChanged: string;
  readonly stepChangedHelp: string;
  /** In a question that took the place of one just answered: what that answer was to, and how it was recorded (null while it is on its way). */
  readonly earlierAnswer: (action: string, record: string | null) => string;
  /** In a question that took the place of one whose answer never was confirmed: that it is about the earlier one, and what that answer was to. */
  readonly earlierAnswerFailed: string;
  readonly earlierAnswerLost: (action: string) => string;
  /** Beside an open term: this person has to answer it. */
  readonly termYours: string;
  /** Beside an open term: the other side has to answer it. */
  readonly termWaiting: string;
  /** Beside an open term, for someone who can only look on. */
  readonly termOpen: string;
  readonly termAgreed: string;
  readonly termSending: string;
  readonly termNotConfirmed: string;
  /** In place of a value nobody has suggested yet. */
  readonly termBlank: string;
  /** Before a value that is only suggested, and before the one it would replace. */
  readonly termSuggested: string;
  readonly termBefore: string;
  readonly suggestedBy: (person: string, when: string) => string;
  readonly acceptedBy: (person: string, when: string) => string;
  readonly waitingFor: (side: string) => string;
  /** The accepting button: with the value, or without one too long for a button. */
  readonly acceptTerm: (value: string | null) => string;
  readonly suggestFirst: string;
  readonly suggestOther: string;
  readonly changeSuggestion: string;
  readonly suggestQuestion: string;
  /** The sending button, with exactly what will be sent, or without. */
  readonly sendSuggestion: (value: string | null) => string;
  readonly keepSuggestion: string;
  readonly suggestionMissing: string;
  readonly suggestionSame: string;
  readonly termChanged: string;
  readonly termChangedHelp: string;
  /** It changed after the person answered, and before the answer was in. */
  readonly termChangedMeanwhile: string;
  /** With what was suggested, or null for accepting. */
  readonly termFailedHelp: (value: string | null) => string;
  /** The server heard the answer and changed nothing. */
  readonly termRefused: string;
  readonly termRefusedHelp: string;
  /** What a signature line is called, with who signs there. */
  readonly signatureOf: (person: string) => string;
  /** In the empty drawing area. */
  readonly signatureHint: string;
  /** What a screen reader hears for the empty drawing area. */
  readonly signaturePad: string;
  readonly signatureDrawn: string;
  /** The field to type a name in. */
  readonly signatureName: string;
  /** The signing button: with the document's name, or without one too long for a button. */
  readonly signDocument: (document: string | null) => string;
  readonly signByTyping: string;
  readonly signByHand: string;
  readonly clearSignature: string;
  /** Why it can't be signed yet. */
  readonly signatureMissing: string;
  readonly nameMissing: string;
  readonly signSending: string;
  /** How and when it was signed; null when your server didn't say how. */
  readonly signedHow: (how: 'drawn' | 'typed' | null, when: string) => string;
  readonly waitingToSign: (person: string) => string;
  readonly signChanged: string;
  readonly signChangedHelp: string;
  /** It changed after the person signed, and before the signature was in. */
  readonly signChangedMeanwhile: string;
  /** The line is about newer words than the page shows, or about older ones. */
  readonly signWordsBehind: string;
  readonly signLineBehind: string;
  /** A signature that belongs to other words than the page shows. */
  readonly signedOther: string;
  readonly signedOtherHelp: string;
  readonly signFailed: string;
  readonly signFailedHelp: string;
  /** The server heard it and signed nothing. */
  readonly signRefused: string;
  readonly signRefusedHelp: string;
  readonly sealed: string;
  readonly sealedSince: (when: string) => string;
  readonly sealReference: string;
  /** Where a step of work stands: "Done". */
  readonly step: (state: PrimalStepState) => string;
}

/** A language Primal's parts can speak: set it with PrimalPreferences.speak(). */
export interface PrimalLanguage {
  /** The page's lang: "he". */
  readonly code: string;
  readonly direction: 'ltr' | 'rtl';
  readonly words: PrimalWords;
  /** The fields' messages: what is wrong, and what to type. */
  readonly messages: PrimalMessages;
}

const quoted = (names: readonly string[]) => names.map((n) => `“${n}”`).join(', ');

export const primalEnglish: PrimalLanguage = {
  code: 'en',
  direction: 'ltr',
  messages: primalEnglishMessages,
  words: {
    optional: 'Optional',
    error: 'Error:',
    loading: 'Loading',
    closeDialog: 'Close Dialog',
    closeMessage: 'Close Message',
    notifications: 'Notifications',
    newTab: '(opens in a new tab)',
    pages: 'Pages',
    page: (n) => `Page ${n}`,
    previousPage: 'Previous Page',
    nextPage: 'Next Page',
    decrease: (label) => `Decrease ${label}`,
    increase: (label) => `Increase ${label}`,
    value: 'value',
    dragFiles: 'Drag files here, or ',
    chooseFiles: 'choose them',
    dropFiles: 'Drop to add',
    chosenFiles: 'Chosen files',
    removeFile: (name) => `Remove ${name}`,
    removedFile: (name) => `Removed ${name}.`,
    addedFiles: (names) => (names.length === 1 ? `Added ${names[0]}.` : `Added ${names.length} files.`),
    refusedFiles: (names) =>
      names.length === 1
        ? `${quoted(names)} isn't a kind of file this field takes, so it was left out.`
        : `${quoted(names)} aren't a kind of file this field takes, so they were left out.`,
    copyCode: 'Copy Code',
    copied: 'Copied',
    code: (language) => `${language} code`,
    codeLanguage: 'Code',
    agent: (name) => `${name}, agent`,
    options: (count) => (count === 1 ? '1 option.' : `${count} options.`),
    nothingMatches: (query) => `Nothing matches “${query}”`,
    tryOtherWords: 'Check the spelling, or try a shorter word.',
    clearSearch: 'Clear Search',
    searchFailed: 'Search isn’t answering',
    searchFailedHelp: 'Your words are kept. Try again in a moment.',
    tryAgain: 'Try Again',
    popular: 'Popular',
    results: (count, query) => `${count} ${count === 1 ? 'result' : 'results'} for “${query}”`,
    chooseFromList: 'Choose one of the options in the list.',
    sorted: (column, direction) => `Sorted by ${column}, ${direction}.`,
    originalOrder: 'Back to the original order.',
    asksApproval: (agent) => `${agent} asks for your approval`,
    askedApproval: (agent) => `${agent} asked for approval`,
    canUndo: (how) => `Can be undone: ${how}`,
    cannotUndo: "Can't be undone",
    approve: 'Approve Step',
    decline: 'Decline Step',
    declineReason: (agent) => `What should ${agent} do instead?`,
    keepDeciding: 'Keep Deciding',
    approvedBy: (person, when) => `Approved by ${person}, ${when}`,
    declinedBy: (person, when) => `Declined by ${person}, ${when}`,
    withdrawn: (agent, when) => `Withdrawn by ${agent}, ${when}`,
    timeUnknown: 'time unknown',
    decisionFailed: "We couldn't confirm your answer",
    decisionFailedHelp: 'It may not have arrived. Try again in a moment, or reload the page to see where the step stands.',
    stepChanged: 'The question has changed',
    stepChangedHelp: 'Read it again before you decide.',
    earlierAnswer: (action, record) => `Your last answer was to “${action}”${record ? `: ${record}` : ', and is still on its way'}. This is a new question.`,
    earlierAnswerFailed: "We couldn't confirm your earlier answer",
    earlierAnswerLost: (action) => `It was to “${action}”, and it may not have arrived. Reload the page to see where that step stands.`,
    termYours: 'Your turn',
    termWaiting: 'Waiting',
    termOpen: 'Open',
    termAgreed: 'Agreed',
    termSending: 'Sending',
    termNotConfirmed: 'Not confirmed',
    termBlank: 'not suggested yet',
    termSuggested: 'Suggested',
    termBefore: 'Before',
    suggestedBy: (person, when) => `Suggested by ${person}, ${when}`,
    acceptedBy: (person, when) => `Accepted by ${person}, ${when}`,
    waitingFor: (side) => `Waiting for an answer from ${side}`,
    acceptTerm: (value) => (value === null ? 'Accept Suggestion' : `Accept “${value}”`),
    suggestFirst: 'Make a Suggestion',
    suggestOther: 'Suggest Something Else',
    changeSuggestion: 'Change Suggestion',
    suggestQuestion: 'What do you suggest?',
    sendSuggestion: (value) => (value === null ? 'Send Suggestion' : `Suggest “${value}”`),
    keepSuggestion: 'Go Back',
    suggestionMissing: 'Write what you suggest.',
    suggestionSame: 'This is what is suggested already. Write something else, or go back.',
    termChanged: 'This has changed',
    termChangedHelp: 'Read it again before you answer.',
    termChangedMeanwhile: 'It changed while your answer was on its way. This is where it stands now.',
    termFailedHelp: (value) => `${value === null ? 'It' : `“${value}”`} may not have arrived. Try again in a moment, or reload the page to see where this stands.`,
    termRefused: "Your answer wasn't taken",
    termRefusedHelp: 'Nothing has changed here.',
    signatureOf: (person) => `Signature of ${person}`,
    signatureHint: 'Sign here with a finger, a pen or the mouse',
    signaturePad: 'Drawing area, empty. From a keyboard, type your name instead.',
    signatureDrawn: 'Signature, drawn by hand',
    signatureName: 'Your name, as your signature',
    signDocument: (document) => (document === null ? 'Sign Document' : `Sign “${document}”`),
    signByTyping: 'Type Name Instead',
    signByHand: 'Draw Signature Instead',
    clearSignature: 'Clear Signature',
    signatureMissing: 'Draw your signature first, or type your name instead.',
    nameMissing: 'Type your name first.',
    signSending: 'Your signature is on its way.',
    signedHow: (how, when) => `${how === 'drawn' ? 'Signed by hand' : how === 'typed' ? 'Signed by typing' : 'Signed'}, ${when}`,
    waitingToSign: (person) => `Waiting for ${person} to sign`,
    signChanged: 'The document has changed',
    signChangedHelp: 'Read it again before you sign.',
    signChangedMeanwhile: "Your signature was for what it said before, and you haven't signed what it says now. Read it again before you sign.",
    signWordsBehind: "The new words aren't on this page yet, and you haven't signed them. Wait a moment, or reload the page to read them.",
    signLineBehind: "The words on this page are new, and this place to sign isn't ready for them yet. Wait a moment, or reload the page.",
    signedOther: 'This signature is for another version',
    signedOtherHelp: "It wasn't given to the words on this page. Reload the page to see where this stands.",
    signFailed: "We couldn't confirm your signature",
    signFailedHelp: 'It may not have arrived. Try again in a moment, or reload the page to see where this stands.',
    signRefused: "Your signature wasn't taken",
    signRefusedHelp: 'Nothing was signed. What you drew or typed is still here.',
    sealed: 'Sealed',
    sealedSince: (when) => `Closed to changes since ${when}`,
    sealReference: 'Reference',
    step: (state) => ({ done: 'Done', now: 'Now', waiting: 'Waiting for a person', next: 'Next', failed: 'Failed', skipped: 'Skipped' })[state],
  },
};

/** Hebrew, written in Hebrew. Buttons are nouns of action, so they address everyone the same way. */
export const primalHebrew: PrimalLanguage = {
  code: 'he',
  direction: 'rtl',
  messages: primalHebrewMessages,
  words: {
    optional: 'לא חובה',
    error: 'שגיאה:',
    loading: 'בטעינה',
    closeDialog: 'סגירת החלון',
    closeMessage: 'סגירת ההודעה',
    notifications: 'הודעות',
    newTab: '(נפתח בכרטיסייה חדשה)',
    pages: 'עמודים',
    page: (n) => `עמוד ${n}`,
    previousPage: 'העמוד הקודם',
    nextPage: 'העמוד הבא',
    decrease: (label) => `הפחתה: ${label}`,
    increase: (label) => `הוספה: ${label}`,
    value: 'ערך',
    dragFiles: 'אפשר לגרור לכאן קבצים, או ',
    chooseFiles: 'לבחור אותם',
    dropFiles: 'שחרור כאן יוסיף אותם',
    chosenFiles: 'הקבצים שנבחרו',
    removeFile: (name) => `הסרת ${name}`,
    removedFile: (name) => `${name} הוסר.`,
    addedFiles: (names) => (names.length === 1 ? `${names[0]} נוסף.` : `נוספו ${names.length} קבצים.`),
    refusedFiles: (names) =>
      names.length === 1
        ? `השדה לא מקבל קבצים מהסוג של ${quoted(names)}, ולכן הקובץ לא נוסף.`
        : `השדה לא מקבל קבצים מהסוג של ${quoted(names)}, ולכן הם לא נוספו.`,
    copyCode: 'העתקת הקוד',
    copied: 'הועתק',
    code: (language) => `קוד ${language}`,
    codeLanguage: 'קוד',
    agent: (name) => `${name}, סוכן AI`,
    options: (count) => (count === 1 ? 'אפשרות אחת.' : `${count} אפשרויות.`),
    nothingMatches: (query) => `אין תוצאות עבור “${query}”`,
    tryOtherWords: 'כדאי לבדוק את האיות או לנסות מילה קצרה יותר.',
    clearSearch: 'ניקוי החיפוש',
    searchFailed: 'החיפוש לא מגיב',
    searchFailedHelp: 'מה שהקלדת נשמר. אפשר לנסות שוב בעוד רגע.',
    tryAgain: 'ניסיון נוסף',
    popular: 'נפוצים',
    results: (count, query) => (count === 1 ? `תוצאה אחת עבור “${query}”` : `${count} תוצאות עבור “${query}”`),
    chooseFromList: 'יש לבחור אחת מהאפשרויות ברשימה.',
    sorted: (column, direction) => `ממוין לפי ${column}, ${direction === 'ascending' ? 'בסדר עולה' : 'בסדר יורד'}.`,
    originalOrder: 'חזרה לסדר המקורי.',
    asksApproval: (agent) => `בקשת אישור מאת ${agent}`,
    askedApproval: (agent) => `בקשת אישור מאת ${agent}`,
    canUndo: (how) => `אפשר לבטל: ${how}`,
    cannotUndo: 'אי אפשר לבטל',
    approve: 'אישור הצעד',
    decline: 'דחיית הצעד',
    declineReason: () => 'מה כדאי לעשות במקום זה?',
    keepDeciding: 'חזרה להחלטה',
    approvedBy: (person, when) => `אושר על ידי ${person}, ${when}`,
    declinedBy: (person, when) => `נדחה על ידי ${person}, ${when}`,
    withdrawn: (agent, when) => `הבקשה נמשכה על ידי ${agent}, ${when}`,
    timeUnknown: 'המועד לא ידוע',
    decisionFailed: 'לא ברור אם התשובה התקבלה',
    decisionFailedHelp: 'אפשר לנסות שוב בעוד רגע, או לטעון את הדף מחדש ולראות מה מצב הצעד.',
    stepChanged: 'השאלה השתנתה',
    stepChangedHelp: 'כדאי לקרוא אותה שוב לפני שמחליטים.',
    earlierAnswer: (action, record) => `התשובה הקודמת שלך הייתה ל„${action}”${record ? `: ${record}` : ', והיא עדיין בדרך'}. זאת שאלה חדשה.`,
    earlierAnswerFailed: 'לא ברור אם התשובה הקודמת התקבלה',
    earlierAnswerLost: (action) => `היא הייתה ל„${action}”, וייתכן שלא הגיעה. טעינה מחדש של הדף תראה מה מצב הצעד ההוא.`,
    termYours: 'תורך',
    termWaiting: 'בהמתנה',
    termOpen: 'פתוח',
    termAgreed: 'הוסכם',
    termSending: 'בשליחה',
    termNotConfirmed: 'לא ברור אם התקבל',
    termBlank: 'עוד אין הצעה',
    termSuggested: 'ההצעה',
    termBefore: 'לפני כן',
    suggestedBy: (person, when) => `הצעה של ${person}, ${when}`,
    acceptedBy: (person, when) => `התקבל על ידי ${person}, ${when}`,
    waitingFor: (side) => `ממתין לתשובה של ${side}`,
    acceptTerm: (value) => (value === null ? 'קבלת ההצעה' : `הסכמה ל„${value}”`),
    suggestFirst: 'הצעה ראשונה',
    suggestOther: 'הצעה אחרת',
    changeSuggestion: 'שינוי ההצעה',
    suggestQuestion: 'מה ההצעה שלך?',
    sendSuggestion: (value) => (value === null ? 'שליחת ההצעה' : `להציע „${value}”`),
    keepSuggestion: 'חזרה',
    suggestionMissing: 'צריך לכתוב מה ההצעה.',
    suggestionSame: 'זאת כבר ההצעה. אפשר לכתוב משהו אחר, או לחזור.',
    termChanged: 'יש כאן שינוי',
    termChangedHelp: 'כדאי לקרוא שוב לפני שעונים.',
    termChangedMeanwhile: 'זה השתנה בזמן שהתשובה שלך הייתה בדרך. זה המצב עכשיו.',
    termFailedHelp: (value) => `ייתכן ש${value === null ? 'התשובה' : `ההצעה „${value}”`} לא הגיעה. אפשר לנסות שוב בעוד רגע, או לטעון את הדף מחדש ולראות מה המצב.`,
    termRefused: 'התשובה שלך לא התקבלה',
    termRefusedHelp: 'שום דבר לא השתנה כאן.',
    signatureOf: (person) => `החתימה של ${person}`,
    signatureHint: 'כאן חותמים, באצבע, בעט או בעכבר',
    signaturePad: 'אזור לציור החתימה, ריק. מהמקלדת אפשר להקליד שם במקום.',
    signatureDrawn: 'חתימה בכתב יד',
    signatureName: 'השם שלך, בתור חתימה',
    signDocument: (document) => (document === null ? 'חתימה על המסמך' : `חתימה על „${document}”`),
    signByTyping: 'להקליד שם במקום',
    signByHand: 'לחתום ביד במקום',
    clearSignature: 'ניקוי החתימה',
    signatureMissing: 'קודם חותמים כאן ביד, או מקלידים שם במקום.',
    nameMissing: 'קודם צריך להקליד שם.',
    signSending: 'החתימה שלך בדרך.',
    signedHow: (how, when) => `${how === 'drawn' ? 'נחתם ביד' : how === 'typed' ? 'נחתם בהקלדה' : 'נחתם'}, ${when}`,
    waitingToSign: (person) => `ממתין לחתימה של ${person}`,
    signChanged: 'המסמך השתנה',
    signChangedHelp: 'כדאי לקרוא אותו שוב לפני שחותמים.',
    signChangedMeanwhile: 'החתימה שלך הייתה על הנוסח הקודם, ועל הנוסח החדש עוד לא חתמת. כדאי לקרוא אותו שוב לפני שחותמים.',
    signWordsBehind: 'הנוסח החדש עוד לא מופיע בדף, ועוד לא חתמת עליו. אפשר לחכות רגע, או לטעון את הדף מחדש ולקרוא אותו.',
    signLineBehind: 'הנוסח בדף חדש, ועוד אי אפשר לחתום עליו כאן. אפשר לחכות רגע, או לטעון את הדף מחדש.',
    signedOther: 'החתימה הזאת היא על נוסח אחר',
    signedOtherHelp: 'היא לא ניתנה על מה שכתוב בדף הזה. אפשר לטעון את הדף מחדש ולראות מה המצב.',
    signFailed: 'לא ברור אם החתימה שלך התקבלה',
    signFailedHelp: 'ייתכן שהיא לא הגיעה. אפשר לנסות שוב בעוד רגע, או לטעון את הדף מחדש ולראות מה המצב.',
    signRefused: 'החתימה שלך לא התקבלה',
    signRefusedHelp: 'שום דבר לא נחתם. מה שציירת או הקלדת עדיין כאן.',
    sealed: 'חתום וסגור',
    sealedSince: (when) => `סגור לשינויים מאז ${when}`,
    sealReference: 'סימוכין',
    step: (state) => ({ done: 'בוצע', now: 'עכשיו', waiting: 'ממתין לתשובה', next: 'בהמשך', failed: 'נכשל', skipped: 'דולג' })[state],
  },
};
