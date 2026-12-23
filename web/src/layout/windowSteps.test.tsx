// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { createBrowserRouter, Link, RouterProvider, useSearchParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PageChanges } from './PageChanges';
import { keepWindowSteps, useWindowStep } from './windowSteps';

function Window({ name, open, onClose }: { name: string; open: boolean; onClose: () => void }) {
  useWindowStep(open, onClose);
  return !open ? null : (
    <div role="dialog" aria-label={name}>
      <button type="button" onClick={onClose}>
        Close {name}
      </button>
      <Link to="/other">Away from {name}</Link>
    </div>
  );
}

function Page() {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  const [params, setParams] = useSearchParams();
  return (
    <>
      <h1>Page</h1>
      <button type="button" onClick={() => setOuter(true)}>
        Open outer
      </button>
      <button type="button" onClick={() => setInner(true)}>
        Open inner
      </button>
      <button type="button" onClick={() => setParams({ x: '7' }, { replace: true })}>
        Move
      </button>
      <Link to="/other">Plain</Link>
      <Window name="outer" open={outer} onClose={() => setOuter(false)} />
      <Window name="inner" open={inner} onClose={() => setInner(false)} />
      <Window
        name="summary"
        open={params.has('summary')}
        onClose={() => setParams((now) => (now.delete('summary'), now), { replace: true })}
      />
    </>
  );
}

const steps = () => (window.history.state as { windowSteps?: number } | null)?.windowSteps ?? 0;
const click = (name: string, role = 'button') => fireEvent.click(screen.getByRole(role, { name }));
const back = () => act(async () => window.history.back());
/** Longer than the moment in which a closed window's step is kept for a page change. */
const aMoment = () => act(() => new Promise((resolve) => setTimeout(resolve, 120)));

let router: ReturnType<typeof createBrowserRouter>;

function show(url: string) {
  // each test starts on entries of its own: before, then the page
  window.history.pushState({ idx: 0, key: 'before' }, '', '/before');
  window.history.pushState({ idx: 1, key: 'page' }, '', url);
  router = createBrowserRouter([
    {
      element: <PageChanges />,
      children: [
        { path: '/before', element: <h1>Before</h1> },
        { path: '/page', element: <Page /> },
        { path: '/other', element: <h1>Other</h1> },
      ],
    },
  ]);
  render(<RouterProvider router={router} />);
}

describe('windowSteps', () => {
  beforeEach(keepWindowSteps);

  afterEach(async () => {
    cleanup();
    router.dispose();
    await aMoment();
  });

  it('goes back out of a window, then out of the page', async () => {
    show('/page');
    click('Open outer');
    expect(steps()).toBe(1);

    await back();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('heading').textContent).toBe('Page');

    await back();
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Before'));
  });

  it('closes one window at a time', async () => {
    show('/page');
    click('Open outer');
    click('Open inner');
    expect(steps()).toBe(2);

    await back();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'inner' })).toBeNull());
    expect(screen.queryByRole('dialog', { name: 'outer' })).not.toBeNull();
  });

  it('takes the step back when the window closes another way', async () => {
    show('/page');
    click('Open outer');
    click('Close outer');
    await waitFor(() => expect(steps()).toBe(0));

    await back();
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Before'));
  });

  it('puts the page a link in a window leads to in place of the step', async () => {
    show('/page');
    click('Open outer');
    click('Away from outer', 'link');
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Other'));
    await aMoment();
    expect(steps()).toBe(0);

    await back();
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Page'));
    expect(steps()).toBe(0);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps an address that changed behind the window, after a link in it as after back', async () => {
    show('/page');
    click('Open outer');
    click('Move');
    click('Away from outer', 'link');
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Other'));
    await aMoment();

    await back();
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Page'));
    expect(window.location.search).toBe('?x=7');
    expect(router.state.location.search).toBe('?x=7');

    await back();
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Before'));
    expect(window.location.search).toBe('');
  });

  it('keeps it through two windows as well', async () => {
    show('/page');
    click('Open outer');
    click('Move');
    click('Open inner');
    click('Away from inner', 'link');
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Other'));
    await aMoment();

    await back();
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Page'));
    await aMoment();
    expect(steps()).toBe(0);
    expect(window.location.search).toBe('?x=7');

    await back();
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Before'));
  });

  it('leads to the page after a click right behind the closing one', async () => {
    show('/page');
    click('Open outer');
    click('Close outer');
    click('Plain', 'link');
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Other'));
    await aMoment();
    expect(window.location.pathname).toBe('/other');

    await back();
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Page'));
  });

  it('takes a window that lives in the address out of the page too', async () => {
    show('/page?summary=7');
    expect(steps()).toBe(1);

    await back();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await aMoment();
    expect(window.location.search).toBe('');
    expect(steps()).toBe(0);
  });

  it('closes the same one with its button and stays closed', async () => {
    show('/page?summary=7');
    click('Close summary');
    await waitFor(() => expect(steps()).toBe(0));
    expect(window.location.search).toBe('');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
