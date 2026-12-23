// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tutorialQueryKey } from '../api/queries/tutorial';
import { renderPage } from '../testing/renderPage';
import { en } from '../i18n/en';
import { TutorialHint } from './TutorialHint';

const lift = () => document.documentElement.style.getPropertyValue('--toast-lift');

function open(step: string, overPage: boolean) {
  return renderPage({
    path: '/',
    url: '/',
    element: <TutorialHint steps={['MAP_BARBARIAN']} overPage={overPage} />,
    data: [[tutorialQueryKey, { active: true, current: { key: step, kind: 'STEP', index: 5, total: 11 } }]],
  });
}

describe('TutorialHint', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lifts the notices above it while it floats over the page, and only then', () => {
    open('MAP_BARBARIAN', true);
    expect(lift()).toBe('12px');
    cleanup();
    expect(lift()).toBe('');
    open('MAP_BARBARIAN', false);
    expect(lift()).toBe('');
    cleanup();
    open('HEADQUARTERS', true);
    expect(lift()).toBe('');
  });

  it('starts folded again when the next step is on the same page', async () => {
    const at = (key: string) => ({ active: true, current: { key, kind: 'STEP', index: 1, total: 11 } });
    const { queryClient } = renderPage({
      path: '/',
      url: '/',
      element: <TutorialHint steps={['WOODCUTTER', 'BARRACKS']} />,
      data: [[tutorialQueryKey, at('WOODCUTTER')]],
    });
    fireEvent.click(screen.getByRole('button', { name: en.tutorial.readMore }));
    expect(screen.queryByRole('button', { name: en.tutorial.readMore })).toBeNull();
    act(() => queryClient.setQueryData(tutorialQueryKey, at('BARRACKS')));
    expect(await screen.findByText('Build the Barracks')).toBeTruthy();
    expect(screen.getByRole('button', { name: en.tutorial.readMore })).toBeTruthy();
  });
});
