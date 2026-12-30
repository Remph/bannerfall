// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FoldAway } from './FoldAway';

describe('FoldAway', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps what left for a moment, out of reach, and then drops it', () => {
    const { container, rerender } = render(<FoldAway>{<p>Attack!</p>}</FoldAway>);
    rerender(<FoldAway>{null}</FoldAway>);
    expect(container.querySelector('[inert]')?.textContent).toBe('Attack!');
    act(() => vi.advanceTimersByTime(1000));
    expect(container.innerHTML).toBe('');
  });

  it('shows a new notice at once while the old one still folds', () => {
    const { container, rerender } = render(<FoldAway>{<p>one</p>}</FoldAway>);
    rerender(<FoldAway>{null}</FoldAway>);
    rerender(<FoldAway>{<p>two</p>}</FoldAway>);
    act(() => vi.advanceTimersByTime(1000));
    expect(container.innerHTML).toBe('<p>two</p>');
  });

  it('is gone at once with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { container, rerender } = render(<FoldAway>{<p>Attack!</p>}</FoldAway>);
    rerender(<FoldAway>{null}</FoldAway>);
    expect(container.innerHTML).toBe('');
  });
});
