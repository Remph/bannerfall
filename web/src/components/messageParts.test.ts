import { describe, expect, it } from 'vitest';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import { messageParts } from './messageParts';

describe('messageParts', () => {
  it('takes the first sentence as the title, without its full stop', () => {
    expect(messageParts('That did not work. Try again.')).toEqual({ title: 'That did not work', text: 'Try again.' });
    expect(messageParts('Fertig!')).toEqual({ title: 'Fertig!', text: '' });
  });

  it('does not end a sentence at a date or an abbreviation', () => {
    expect(messageParts('Gesperrt bis 12. Dezember. Warte bis dahin.')).toEqual({
      title: 'Gesperrt bis 12. Dezember',
      text: 'Warte bis dahin.',
    });
    expect(messageParts('Nur Banner, z. B. Holz und Lehm.').text).toBe('');
  });

  it('ends a sentence after a time and after a name with a digit', () => {
    expect(messageParts('Gesperrt bis 24. Dez., 14:00. Grund: Spam').title).toBe('Gesperrt bis 24. Dez., 14:00');
    expect(messageParts('There is no player called Tom99. Nothing was sent.').text).toBe('Nothing was sent.');
  });

  it.each([
    ['de', de.errors],
    ['en', en.errors],
  ])('every error has a title one can read at a glance (%s)', (_, errors) => {
    const tooLong = Object.entries(errors).filter(([, message]) => {
      const { title, text } = messageParts(message);
      return title.length > 62 || text.length > 90 || messageParts(text).text !== '';
    });
    expect(tooLong).toEqual([]);
  });
});
