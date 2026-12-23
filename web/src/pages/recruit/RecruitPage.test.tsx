// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecruitBuilding } from '../../api/queries/recruitment';
import { recruitmentQueryKey } from '../../api/queries/recruitment';
import { recruitTemplatesQueryKey } from '../../api/queries/recruitTemplates';
import { troopsQueryKey, type Troops } from '../../api/queries/troops';
import { villageQueryKey } from '../../api/queries/villages';
import { FIXTURE_NOW, village } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { RecruitPage } from './RecruitPage';

// the request itself is the typed client's; here only what the page sends
const recruit = vi.hoisted(() => vi.fn());
vi.mock('../../api/queries/recruitment', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/queries/recruitment')>();
  return {
    ...original,
    useEnqueueRecruitAll: () => ({ mutate: recruit, isPending: false, isError: false, variables: undefined }),
  };
});

const cost = { wood: 50, clay: 30, iron: 20 };

const buildings: RecruitBuilding[] = [
  {
    building: 'BARRACKS',
    level: 5,
    units: [
      {
        unit: 'SPEARMAN',
        cost,
        pop: 1,
        secondsPerUnit: 60,
        available: true,
        missing: [],
        maxAffordable: 80,
        atHome: 12,
        dismissSecondsPerUnit: 20,
      },
      {
        unit: 'AXEMAN',
        cost,
        pop: 1,
        secondsPerUnit: 70,
        available: false,
        missing: [{ building: 'SMITHY', level: 20 }],
        maxAffordable: 0,
        atHome: 0,
        dismissSecondsPerUnit: 25,
      },
    ],
    queue: [],
    dismissQueue: [],
  },
  { building: 'STABLE', level: 0, units: [], queue: [], dismissQueue: [] },
];

const troops: Troops = { home: {}, supportsHere: [], ownUnitsElsewhere: [], outgoing: [], incoming: [] };

function open(building: string, data: RecruitBuilding[] = buildings, language: 'en' | 'de' = 'en') {
  return renderPage({
    path: '/v/:villageId/recruit/:building',
    url: `/v/${village.id}/recruit/${building}`,
    element: <RecruitPage />,
    data: [
      [villageQueryKey(village.id), village],
      [recruitmentQueryKey(village.id), data],
      [troopsQueryKey(village.id), troops],
      [recruitTemplatesQueryKey, []],
    ],
    language,
  });
}

describe('RecruitPage', () => {
  beforeEach(() => {
    recruit.mockReset();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FIXTURE_NOW));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows the tabs of the recruiting buildings and the units of the open one', () => {
    open('barracks');

    expect(screen.getByRole('heading', { level: 1, name: 'Recruit' })).toBeTruthy();
    const tabs = within(screen.getByRole('navigation', { name: 'Recruiting buildings' }));
    expect(tabs.getByRole('link', { name: /Barracks/ }).textContent).toContain('Lv 5');
    // buildings not built yet are no tabs: one line names them and leads to the Town Hall
    expect(tabs.queryByRole('link', { name: /Stable/ })).toBeNull();
    expect(screen.getByText(/Later: .*Stable/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Units (Barracks)' })).toBeTruthy();
    expect(screen.getByLabelText('Number of units to recruit: Spearman')).toBeTruthy();
    expect(screen.getAllByText('0 at home')).toHaveLength(2);
  });

  it('says what a locked unit still needs and offers no field for it', () => {
    open('barracks');

    expect(screen.queryByLabelText('Number of units to recruit: Axeman')).toBeNull();
    expect(screen.getByText('Axeman')).toBeTruthy();
    expect(screen.getByText(/Smithy/)).toBeTruthy();
  });

  const count = (unit: string) => screen.getByLabelText(`Number of units to recruit: ${unit}`);

  it('sends the typed count with the one button under the list', () => {
    open('barracks');

    expect(screen.getByText('Enter a number for a unit first.')).toBeTruthy();
    const button = () => screen.getByRole('button', { name: 'Recruit' }) as HTMLButtonElement;
    expect(button().disabled).toBe(true);
    fireEvent.change(count('Spearman'), { target: { value: '10' } });
    fireEvent.click(button()); // still the only one: a row has none of its own

    expect(recruit.mock.calls[0]?.[0]).toEqual([{ unit: 'SPEARMAN', count: 10 }]);
  });

  it('sends with Enter too, but nothing while the count is too much', () => {
    open('barracks');

    fireEvent.change(count('Spearman'), { target: { value: '9999' } });
    fireEvent.keyDown(count('Spearman'), { key: 'Enter' });
    expect(recruit).not.toHaveBeenCalled();
    fireEvent.change(count('Spearman'), { target: { value: '2' } });
    fireEvent.keyDown(count('Spearman'), { key: 'Enter' });
    expect(recruit.mock.calls[0]?.[0]).toEqual([{ unit: 'SPEARMAN', count: 2 }]);
  });

  it('shows the total in the place of the price, and why a count is too much in a line that is always there', () => {
    open('barracks');

    const row = count('Spearman').closest('li') as HTMLElement;
    const parts = () => [row.querySelectorAll('li').length, row.querySelectorAll('p').length];
    const before = parts();
    expect(within(row).getByRole('list', { name: 'Cost per unit' })).toBeTruthy();
    fireEvent.change(count('Spearman'), { target: { value: '9999' } });
    expect(within(row).queryByRole('list', { name: 'Cost per unit' })).toBeNull();
    expect(within(row).getByText('499,950')).toBeTruthy(); // 9,999 x 50 wood
    expect(within(row).getByText('The warehouse is too small.')).toBeTruthy();
    // nothing was added to the row or taken from it, so it can't change its height
    expect(parts()).toEqual(before);
  });

  it('keeps Dismiss behind the row’s "…" (1.7 design review)', () => {
    renderPage({
      path: '/v/:villageId/recruit/:building',
      url: `/v/${village.id}/recruit/barracks`,
      element: <RecruitPage />,
      data: [
        [villageQueryKey(village.id), { ...village, unitsHome: { SPEARMAN: 12 } }],
        [recruitmentQueryKey(village.id), buildings],
        [troopsQueryKey(village.id), troops],
        [recruitTemplatesQueryKey, []],
      ],
    });

    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'More for Spearman' }));
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
  });

  it('sends a building that is not built to the Town Hall', () => {
    open('stable');

    expect(screen.getByText('Stable not built yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Build it in the Town Hall' }).getAttribute('href')).toBe(
      `/v/${village.id}/hq#STABLE`,
    );
  });

  it('opens the barracks for an unknown building name', () => {
    open('moat');

    expect(screen.getByRole('heading', { name: 'Units (Barracks)' })).toBeTruthy();
  });

  it('is shown in German too', () => {
    open('barracks', buildings, 'de');

    expect(screen.getByRole('heading', { level: 1, name: 'Rekrutieren' })).toBeTruthy();
  });
});
