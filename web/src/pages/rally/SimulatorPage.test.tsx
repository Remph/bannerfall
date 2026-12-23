// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { meQueryKey } from '../../api/queries/auth';
import { bannersQueryKey } from '../../api/queries/banners';
import { recruitmentQueryKey, type RecruitBuilding } from '../../api/queries/recruitment';
import { reportQueryKey, reportsQueryKey, type BattleReport } from '../../api/queries/reports';
import { smithyQueryKey } from '../../api/queries/smithy';
import { troopsQueryKey, type Troops } from '../../api/queries/troops';
import { tutorialQueryKey } from '../../api/queries/tutorial';
import { villageQueryKey } from '../../api/queries/villages';
import { worldQueryKey } from '../../api/queries/world';
import { SIMULATOR_REPORT_LOOKBACK } from '../../game/simulator';
import { banners, FIXTURE_NOW, me, smithy, tutorial, village, world } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { SimulatorPage } from './SimulatorPage';

const troops: Troops = {
  home: { SPEARMAN: 50, AXEMAN: 30 },
  supportsHere: [],
  ownUnitsElsewhere: [],
  outgoing: [],
  incoming: [],
};

const noTroops: Troops = { home: {}, supportsHere: [], ownUnitsElsewhere: [], outgoing: [], incoming: [] };

const noReports = {
  items: [],
  page: 0,
  size: SIMULATOR_REPORT_LOOKBACK,
  total: 0,
  unread: 0,
  newestId: 0,
  barbarian: 0,
  counts: {},
};

interface Day {
  /** No Banner Hall in any village (the banner fields wait behind "More options"). */
  noHall?: boolean;
  /** What the village's buildings can recruit (the fresh form lists these and the units it has). */
  recruitment?: RecruitBuilding[];
  /** The village's troops (the default has spearmen and axemen at home). */
  troops?: Troops;
  /** A battle report the form is filled in from (`?report=`). */
  report?: BattleReport;
  worstWall?: number;
}

function recruitUnit(unit: RecruitBuilding['units'][number]['unit'], available: boolean) {
  return {
    unit,
    cost: { wood: 50, clay: 30, iron: 10 },
    pop: 1,
    secondsPerUnit: 60,
    available,
    missing: [],
    maxAffordable: 0,
    atHome: 0,
    dismissSecondsPerUnit: 10,
  };
}

/** Day 1: a barracks that recruits spearmen only. */
const barracksOnly: RecruitBuilding[] = [
  {
    building: 'BARRACKS',
    level: 1,
    units: [recruitUnit('SPEARMAN', true), recruitUnit('SWORDSMAN', false), recruitUnit('AXEMAN', false)],
    queue: [],
    dismissQueue: [],
  },
];

/** A battle report as the simulator takes it; the rest is filled with neutral values. */
function reportWith(overrides: Partial<BattleReport>): BattleReport {
  return {
    type: 'BATTLE',
    attacker: { id: 9, name: 'Far', x: 9, y: 9, playerId: 9, playerName: 'Other' },
    defender: { id: 10, name: 'Near', x: 10, y: 10, playerId: 10, playerName: 'Someone' },
    outcome: 'ATTACKER_WON',
    luck: 0,
    attackerUnits: { AXEMAN: 100 },
    attackerLosses: { AXEMAN: 30 },
    catapultTarget: null,
    defenderSide: {
      units: { SPEARMAN: 80 },
      losses: { SPEARMAN: 80 },
      stacks: [],
      wallBefore: 3,
      wallAfter: 1,
      catapultLevelBefore: null,
      catapultLevelAfter: null,
    },
    scouting: null,
    loot: { wood: 0, clay: 0, iron: 0 },
    loyalty: null,
    ...overrides,
  } as BattleReport;
}

function open(language: 'en' | 'de' = 'en', day: Day = {}) {
  const hallless = day.noHall === true;
  return renderPage({
    path: '/v/:villageId/rally/simulator',
    url: `/v/${village.id}/rally/simulator${day.report === undefined ? '' : '?report=7'}`,
    element: <SimulatorPage />,
    data: [
      [meQueryKey, me],
      [
        villageQueryKey(village.id),
        hallless ? { ...village, buildings: { ...village.buildings, BANNER_HALL: 0 } } : village,
      ],
      [troopsQueryKey(village.id), day.troops ?? troops],
      [worldQueryKey, world],
      [
        bannersQueryKey,
        hallless ? { ...banners, villages: banners.villages.map((row) => ({ ...row, hallLevel: 0 })) } : banners,
      ],
      ...(day.recruitment === undefined
        ? []
        : [[recruitmentQueryKey(village.id), day.recruitment] as [readonly unknown[], unknown]]),
      [smithyQueryKey(village.id), smithy],
      [tutorialQueryKey, tutorial],
      [[...reportsQueryKey, 'recent', SIMULATOR_REPORT_LOOKBACK], noReports],
      ...(day.report === undefined
        ? []
        : [
            [reportQueryKey(7), { id: 7, payload: day.report, worstWall: day.worstWall ?? null }] as [
              readonly unknown[],
              unknown,
            ],
          ]),
    ],
    language,
  });
}

const count = (label: string) => (screen.getByRole('textbox', { name: label }) as HTMLInputElement).value;

/** The render test of the attack simulator: both sides, the report picker, filling in and the check. */
describe('SimulatorPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FIXTURE_NOW));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows the attacker, the defender, the report picker and Simulate', () => {
    open();
    expect(screen.getByRole('heading', { level: 1, name: 'Attack simulator' })).toBeTruthy();
    for (const title of ['Report', 'Attacker', 'Defender']) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    }
    expect(screen.getByText('You have no battle reports yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Simulate' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Rally Point/ }).getAttribute('href')).toBe(`/v/${village.id}/rally`);
  });

  it('counts the worst wall the server names for a lost attack on barbarians, and says so', () => {
    const report = reportWith({
      outcome: 'DEFENDER_WON',
      defender: { id: 10, name: null, x: 10, y: 10, playerId: null, playerName: null },
      defenderSide: null,
    });
    open('en', { report, worstWall: 13 });

    expect(count('Wall level')).toBe('13');
    expect(screen.getByText(/wall 13/)).toBeTruthy();
  });

  it('asks for an attacking unit before it simulates', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate' }));
    expect(screen.getByText('Type in at least one attacking unit.')).toBeTruthy();
  });

  it('fills the attacker with the units at home', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'My units here' }));
    expect(count('Attacking: Spearman')).toBe('50');
    expect(count('Attacking: Axeman')).toBe('30');
    // a unit the village has none of stays empty
    expect(count('Attacking: Light Cavalry')).toBe('');
  });

  it('speaks German', () => {
    open('de');
    expect(screen.getByRole('heading', { level: 1, name: 'Angriffssimulator' })).toBeTruthy();
  });

  it('a report with morale opens the folded fields, and they stay while being cleared', () => {
    open('en', { noHall: true, report: reportWith({ morale: 0.8 }) });
    const morale = screen.getByRole('textbox', { name: /Attacker’s morale/ }) as HTMLInputElement;
    expect(morale.value).toBe('80');
    // no toggle while the side holds a value: it could not be folded away unseen
    expect(screen.queryAllByRole('button', { name: /^(More|Fewer) options$/ })).toHaveLength(1);
    fireEvent.change(morale, { target: { value: '' } });
    // the emptied field stays under the player's hand, and the side can be folded now
    expect(screen.getByRole('textbox', { name: /Attacker’s morale/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fewer options' })).toBeTruthy();
  });

  it('without a Banner Hall the banner fields and morale wait behind "More options"', () => {
    open('en', { noHall: true });
    const war = { name: 'War banner of the attacking village' };
    expect(screen.queryByRole('combobox', war)).toBeNull();
    expect(screen.queryByRole('textbox', { name: /Attacker’s morale/ })).toBeNull();
    const [attackerMore] = screen.getAllByRole('button', { name: 'More options' });
    fireEvent.click(attackerMore!);
    expect(screen.getByRole('combobox', war)).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /Attacker’s morale/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fewer options' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('a banner picked behind "More options" stays there, and the side cannot fold it away', () => {
    open('en', { noHall: true });
    fireEvent.click(screen.getAllByRole('button', { name: 'More options' })[0]!);
    const war = screen.getByRole('combobox', { name: 'War banner of the attacking village' }) as HTMLSelectElement;
    fireEvent.change(war, { target: { value: '1' } });
    // the same field, still in the open fold (it used to jump out of it), and no toggle to hide it
    expect(screen.getByRole('combobox', { name: 'War banner of the attacking village' })).toBe(war);
    expect(screen.getAllByRole('button', { name: /^(More|Fewer) options$/ })).toHaveLength(1);
  });

  it('with a Banner Hall the banner fields are out, morale still folded', () => {
    open();
    expect(screen.getByRole('combobox', { name: 'War banner of the attacking village' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Bulwark banner in the village' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /Attacker’s morale/ })).toBeNull();
  });

  it('a fresh form lists what the village can recruit and has, the rest behind "Show all units"', () => {
    open('en', { recruitment: barracksOnly });
    // spearmen (recruitable and at home) and axemen (at home); the other units are folded
    const showAll = screen.getAllByRole('button', { name: /^Show all units/ });
    expect(showAll).toHaveLength(2);
    expect(showAll[0]!.textContent).toMatch(/\(\d+ more\)/);
    fireEvent.click(showAll[0]!);
    expect(screen.getAllByRole('button', { name: /^Show all units/ })).toHaveLength(1);
  });

  it('before the first barracks a fresh form lists the units that only wait for it', () => {
    const notBuilt: RecruitBuilding[] = [
      {
        building: 'BARRACKS',
        level: 0,
        units: [
          { ...recruitUnit('SPEARMAN', false), missing: [{ building: 'BARRACKS', level: 1 }] },
          {
            ...recruitUnit('SWORDSMAN', false),
            missing: [
              { building: 'BARRACKS', level: 1 },
              { building: 'SMITHY', level: 1 },
            ],
          },
        ],
        queue: [],
        dismissQueue: [],
      },
    ];
    open('en', { recruitment: notBuilt, troops: noTroops });
    expect(screen.getAllByRole('textbox', { name: 'Attacking: Spearman' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /^Show all units/ })).toHaveLength(2);
    expect(screen.getByRole('textbox', { name: 'Attacking: Spearman' }).closest('li')?.className).not.toMatch(
      /unitRowHidden/,
    );
    expect(screen.getByRole('textbox', { name: 'Attacking: Swordsman' }).closest('li')?.className).toMatch(
      /unitRowHidden/,
    );
  });

  it('clearing a side lists every unit again', () => {
    open('en', { recruitment: barracksOnly });
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear' })[0]!);
    expect(screen.getAllByRole('button', { name: /^Show all units/ })).toHaveLength(1);
  });
});
