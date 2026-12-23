// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nContext } from '../i18n';
import { de } from '../i18n/de';
import { Button } from './Button';
import { WindowButtons } from './WindowButtons';

describe('WindowButtons', () => {
  afterEach(cleanup);

  it('has the quiet action first, then "Back", then what the window does', () => {
    const back = vi.fn();
    render(
      <I18nContext value={{ language: 'de', t: de, setLanguage: () => {} }}>
        <WindowButtons onBack={back} aside={<Button type="button">Entfernen</Button>}>
          <Button type="button">Speichern</Button>
        </WindowButtons>
      </I18nContext>,
    );
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Entfernen',
      'Zurück',
      'Speichern',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(back).toHaveBeenCalledOnce();
  });
});
