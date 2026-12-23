// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { renderPage } from '../testing/renderPage';
import { OPENS_AT_TOP } from './opensAtTop';
import { ScrollToTop } from './ScrollToTop';

function show() {
  renderPage({
    path: '*',
    url: '/v/1/smithy',
    element: (
      <>
        <ScrollToTop />
        <Link to="/v/1" state={OPENS_AT_TOP}>
          Village
        </Link>
        <Link to="/v/1/smithy">Plain</Link>
      </>
    ),
    data: [],
  });
}

describe('ScrollToTop', () => {
  const scrollTo = vi.fn();

  beforeEach(() => {
    window.scrollTo = scrollTo;
  });

  afterEach(() => {
    cleanup();
    scrollTo.mockReset();
  });

  it('scrolls to the top after a link that opens its page at the top', () => {
    show();
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('link', { name: 'Village' }));

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });

  it('tells the slim header at once that the page is at its top', () => {
    show();
    const scrolled = vi.fn();
    window.addEventListener('scroll', scrolled);

    fireEvent.click(screen.getByRole('link', { name: 'Village' }));

    // the browser's own event comes a frame later, in the middle of the page change
    expect(scrolled).toHaveBeenCalledTimes(1);
    window.removeEventListener('scroll', scrolled);
  });

  it('leaves the position alone after any other link', () => {
    show();

    fireEvent.click(screen.getByRole('link', { name: 'Plain' }));

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('returns to where a page was scrolled to', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <>
              <ScrollToTop />
              <Link to="/reports/1">Report</Link>
            </>
          ),
        },
      ],
      { initialEntries: ['/reports'] },
    );
    render(<RouterProvider router={router} />);
    vi.stubGlobal('scrollY', 1470);
    fireEvent.scroll(window);
    fireEvent.click(screen.getByRole('link', { name: 'Report' }));
    vi.stubGlobal('scrollY', 0);
    fireEvent.scroll(window);

    await act(() => router.navigate(-1));

    expect(scrollTo).toHaveBeenCalledWith({ top: 1470, left: 0, behavior: 'instant' });
    vi.unstubAllGlobals();
  });
});
