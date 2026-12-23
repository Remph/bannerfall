// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { renderPage } from '../testing/renderPage';
import { WorldEndContext } from '../layout/worldEnd';
import { LoadError } from './LoadError';

describe('a page that did not load', () => {
  afterEach(cleanup);

  it('names the page and asks again, in an ended world too', () => {
    const retry = vi.fn();
    renderPage({
      path: '/',
      url: '/',
      element: (
        <WorldEndContext value={{ ended: true, frozen: true, restsUntil: null }}>
          <LoadError title="Market" error={new ApiError(500, 'INTERNAL', 'x')} onRetry={retry} />
        </WorldEndContext>
      ),
      data: [],
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Market' })).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('has no button where asking again cannot help', () => {
    renderPage({
      path: '/',
      url: '/',
      element: <LoadError error={new ApiError(404, 'PLAYER_NOT_FOUND', 'x')} />,
      data: [],
    });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });
});
