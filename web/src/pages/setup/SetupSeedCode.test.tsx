// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/errors';
import { worldSettingsKey, type AdminWorldSettings, type SeedCodePreview } from '../../api/queries/admin';
import { meQueryKey } from '../../api/queries/auth';
import { me, pregameWorldSettings } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { SetupPage } from './SetupPage';

// the requests themselves are the typed client's; here only what the wizard sends and shows
const preview = vi.hoisted(() => vi.fn());
const saveSettings = vi.hoisted(() => vi.fn());
const saveDifficulty = vi.hoisted(() => vi.fn());
vi.mock('../../api/queries/admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/queries/admin')>()),
  usePreviewSeedCode: () => ({ mutateAsync: preview }),
  useUpdateWorldSettings: () => ({ mutateAsync: saveSettings }),
  useSetNpcDifficulty: () => ({ mutateAsync: saveDifficulty }),
}));

const CODE = 'BF1-7X53-HSSX-3QCG-T9TD-GN';

/** A code of a wide world with seven custom lords and walls that grow back. */
function answer(patch: Partial<SeedCodePreview> = {}, settings: Partial<AdminWorldSettings> = {}): SeedCodePreview {
  return {
    code: CODE,
    sameMap: true,
    blitzMinutes: 0,
    settings: {
      ...pregameWorldSettings,
      mapSpread: 'WIDE',
      mapSize: 130,
      npcLordCount: 7,
      npcDifficulty: 'CUSTOM',
      barbarianWallsRebuild: true,
      keepPercent: 75,
      ...settings,
    },
    ...patch,
  };
}

function openStart() {
  renderPage({
    path: '/setup',
    url: '/setup?step=start',
    element: <SetupPage />,
    data: [
      [meQueryKey, { ...me, role: 'ADMIN' }],
      [worldSettingsKey, pregameWorldSettings],
    ],
  });
}

function paste(text: string) {
  fireEvent.click(screen.getByRole('button', { name: 'I have a seed code' }));
  fireEvent.change(screen.getByLabelText('Seed code'), { target: { value: text } });
}

/** The value next to a summary label. */
function fact(label: string): string | null {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent ?? null;
}

const differs = /The map will differ/;

describe('SetupPage: a seed code', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = () => {}; // jsdom can't scroll
    preview.mockReset();
    saveSettings.mockReset().mockResolvedValue(undefined);
    saveDifficulty.mockReset().mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it('fills in every step, saves with the code and opens the summary', async () => {
    preview.mockResolvedValue(answer());
    openStart();
    paste(' bf1 7x53-hssx ');
    fireEvent.click(screen.getByRole('button', { name: 'Use code' }));
    await waitFor(() => expect(fact('Starting point')).toBe('From a seed code'));
    expect(preview).toHaveBeenCalledWith(' bf1 7x53-hssx ');
    expect(fact('Map size (fields per side)')).toBe('130 × 130');
    expect(fact('NPC lords')).toBe('7 · Your own rules');
    expect(saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ seedCode: CODE, npcLordCount: 7, barbarianWallsRebuild: true, keepPercent: 75 }),
    );
    // the code's settings hold the custom values, so they are stored before the difficulty is picked
    expect(saveDifficulty).toHaveBeenCalledWith('CUSTOM');
    expect(screen.getByText(/The seed code has filled in every step/)).toBeTruthy();
    expect(screen.queryByText(differs)).toBeNull();
  });

  it('brings the turns of a turn mode code to the server', async () => {
    const turns: Partial<AdminWorldSettings> = {
      mode: 'TURNS',
      turnPace: 'DAILY',
      turnMinutes: 7,
      turnHours: [8, 20],
      turnLimit: 25,
    };
    preview.mockResolvedValue(answer({}, turns));
    openStart();
    paste(CODE);
    fireEvent.click(screen.getByRole('button', { name: 'Use code' }));
    await waitFor(() =>
      expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ ...turns, seedCode: CODE })),
    );
    await waitFor(() => expect(fact('Starting point')).toBe('From a seed code'));
    expect(fact('Turn mode')).toBe('By the day, at 08:00 and 20:00');
    expect(fact('Number of turns')).toBe('25');
  });

  it('counts on Next as well, when its own button was not pressed', async () => {
    preview.mockResolvedValue(answer());
    openStart();
    paste(CODE);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(fact('Starting point')).toBe('From a seed code'));
  });

  it('says so when a change would make another map, and stops when it is changed back', async () => {
    preview.mockResolvedValue(answer());
    openStart();
    paste(CODE);
    fireEvent.click(screen.getByRole('button', { name: 'Use code' }));
    await waitFor(() => expect(fact('Starting point')).toBe('From a seed code'));
    fireEvent.click(screen.getByRole('button', { name: /Map and opponents/ }));
    const lords = await screen.findByLabelText('Lords at the start');
    // the difficulty of the code stays on offer
    expect(screen.getByRole('button', { name: 'Custom' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText('Noble range (fields)'), { target: { value: '50' } });
    expect(screen.queryByText(differs)).toBeNull();
    fireEvent.change(lords, { target: { value: '8' } });
    expect(screen.getByText(differs)).toBeTruthy();
    fireEvent.change(lords, { target: { value: '7' } });
    expect(screen.queryByText(differs)).toBeNull();
  });

  it('a code of another version says that the map is a different one', async () => {
    preview.mockResolvedValue(answer({ sameMap: false }));
    openStart();
    paste(CODE);
    fireEvent.click(screen.getByRole('button', { name: 'Use code' }));
    expect(await screen.findByText(/code is from another version/)).toBeTruthy();
  });

  it('a wrong code stays on the first screen with its reason and saves nothing', async () => {
    preview.mockRejectedValue(new ApiError(400, 'SEED_CODE_INVALID', 'no'));
    openStart();
    paste('BF1-oops');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/not a complete seed code/)).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>('Seed code').value).toBe('BF1-oops');
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it('a starting point picked afterwards drops the code and everything it changed', async () => {
    preview.mockResolvedValue(answer());
    openStart();
    paste(CODE);
    fireEvent.click(screen.getByRole('button', { name: 'Use code' }));
    await waitFor(() => expect(fact('Starting point')).toBe('From a seed code'));
    // back from the summary leads to the starting points, where the code stands
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText(`Seed code: ${CODE}`)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /^Long-running world/ }));
    expect(screen.queryByLabelText(`Seed code: ${CODE}`)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(saveSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({
          seedCode: '',
          npcLordCount: 6,
          barbarianWallsRebuild: pregameWorldSettings.barbarianWallsRebuild,
          keepPercent: pregameWorldSettings.keepPercent,
        }),
      ),
    );
  });

  it('a starting point asks for a new map once, not with every step', async () => {
    openStart();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ seedCode: '' })));
    fireEvent.change(await screen.findByLabelText('World name'), { target: { value: 'Another' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Another', seedCode: null })),
    );
  });
});
