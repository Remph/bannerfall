// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nContext } from '../i18n';
import { en } from '../i18n/en';
import { renderPage } from '../testing/renderPage';
import { SeedCode } from './SeedCode';

const CODE = 'BF1-7X53-HSSX-3QCG-T9TD-GN';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(writeText: (text: string) => Promise<void>) {
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  renderPage({ path: '/', url: '/', element: <SeedCode code={CODE} />, data: [] });
  fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
}

it('copies the whole code with its hyphens', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  show(writeText);
  expect(await screen.findByText('Copied.')).toBeTruthy();
  expect(writeText).toHaveBeenCalledWith(CODE);
});

it('says how to take the code without clipboard access', async () => {
  show(() => Promise.reject(new Error('denied')));
  expect(await screen.findByText(/copy it by hand/)).toBeTruthy();
});

it('does not call another code copied after the settings changed it', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } });
  const page = (code: string) => (
    <I18nContext value={{ language: 'en', t: en, setLanguage: () => {} }}>
      <SeedCode code={code} />
    </I18nContext>
  );
  const { rerender } = render(page(CODE));
  fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
  expect(await screen.findByText('Copied.')).toBeTruthy();
  rerender(page('BF1-WQTC-HWYA-VV7'));
  expect(screen.queryByText('Copied.')).toBeNull();
});
