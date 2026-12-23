// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Message } from './Message';

describe('Message', () => {
  it('keeps a way on out of the words, whose height places the sign', () => {
    const { container, getByRole } = render(
      <Message sign="info" title="Title" text="One sentence.">
        <button type="button">Go on</button>
      </Message>,
    );
    const words = container.querySelector('strong')?.parentElement;
    expect(words?.textContent).toBe('Title One sentence.');
    expect(words?.contains(getByRole('button'))).toBe(false);
  });
});
