// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { isPlayerBusy, watchTyping } from './busyHands';

const page = (html: string) => {
  document.body.innerHTML = html;
};
const field = (selector: string) => document.querySelector<HTMLInputElement>(selector)!;

describe('isPlayerBusy', () => {
  afterEach(() => page(''));

  it('is not on a page that is only read', () => {
    page('<main><button>Build</button><input inputmode="numeric" value="0"><input type="checkbox" checked></main>');
    expect(isPlayerBusy([])).toBe(false);
  });

  it('is while another window is open or the cursor is in a field', () => {
    page('<main></main><dialog open></dialog>');
    expect(isPlayerBusy([])).toBe(true);
    page('<main><input></main>');
    field('input').focus();
    expect(isPlayerBusy([])).toBe(true);
  });

  it('is while a form holds numbers, whoever put them in', () => {
    page('<main><input inputmode="numeric" value="800"></main>');
    expect(isPlayerBusy([])).toBe(true);
  });

  it('is after typing, until the text is gone or the field has left the page', () => {
    page('<aside><input id="chat"></aside>');
    const watch = watchTyping();
    const chat = field('#chat');
    chat.value = 'wait for me';
    chat.dispatchEvent(new Event('input', { bubbles: true }));
    expect(isPlayerBusy(watch.fields)).toBe(true);
    chat.value = '';
    expect(isPlayerBusy(watch.fields)).toBe(false);
    chat.value = 'x';
    chat.remove();
    expect(isPlayerBusy(watch.fields)).toBe(false);
    watch.stop();
  });
});
