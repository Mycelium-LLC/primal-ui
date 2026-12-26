import { primalEnglishMessages, primalHebrewMessages } from './message-words';

describe('A required answer made only of spaces', () => {
  it('is asked for again, like an empty one', () => {
    const el = document.createElement('input');
    el.required = true;
    el.pattern = '.*\\S.*';
    el.value = '  ';
    expect(primalEnglishMessages(el, 'Report name')).toBe('Enter a report name.');
    expect(primalHebrewMessages(el, 'שם הדוח')).toBe('צריך למלא: שם הדוח.');
    el.value = 'Q3';
    expect(primalEnglishMessages(el, 'Report name')).toBeNull();
  });
});
