import type { AdminWorldSettings, NpcDifficulty, SeedCodePreview, WorldSettingsUpdate } from '../../api/queries/admin';
import type { VictoryMode } from '../../api/queries/world';
import { insideNight, playedMs, type RestHours } from '../../game/restHours';
import { withSpread, worldFromForm, worldToForm, type WorldForm } from '../admin/worldForm';

/** The wizard's steps in order. */
export const setupSteps = ['start', 'basics', 'pace', 'map', 'rules', 'victory', 'opening'] as const;
export type SetupStep = (typeof setupSteps)[number];

/**
 * The step Next leads to. The Solo starting point fills in every step, so from the first screen it
 * goes straight to the summary, and so does a seed code; any other way through the wizard goes one
 * step on.
 */
export function nextStepIndex(step: SetupStep, preset: SetupPreset | null, fromCode = false): number {
  const index = setupSteps.indexOf(step);
  return step === 'start' && (fromCode || preset === 'solo')
    ? setupSteps.length - 1
    : Math.min(index + 1, setupSteps.length - 1);
}

/** The starting points on the wizard's first screen (guided world setup). */
export const setupPresets = ['friends', 'blitz', 'turns', 'long', 'coop', 'solo', 'custom'] as const;
export type SetupPreset = (typeof setupPresets)[number];

/** Everything the wizard asks: the world form plus the settings that have their own cards on the admin page. */
export interface SetupForm extends WorldForm {
  npcDifficulty: NpcDifficulty;
  barbarianWallsEnabled: boolean;
  victoryMode: VictoryMode;
  dominationPercent: string;
  victoryHoldHours: string;
  keepCount: string;
  /*
   * No fields of the wizard, but a seed code changes them: the form carries them so that a starting
   * point picked after a code brings the stored ones back.
   */
  barbarianWallStartDays: number;
  barbarianWallMaxLevel: number;
  barbarianWallsRebuild: boolean;
  keepPercent: number;
  /** `datetime-local` text, empty = "set it later". */
  opensAt: string;
  endsAt: string;
}

export function setupFromSettings(settings: AdminWorldSettings): SetupForm {
  return {
    ...worldToForm(settings),
    npcDifficulty: settings.npcDifficulty,
    barbarianWallsEnabled: settings.barbarianWallsEnabled,
    victoryMode: settings.victoryMode,
    dominationPercent: String(settings.dominationPercent),
    victoryHoldHours: String(settings.victoryHoldHours),
    keepCount: String(settings.keepCount),
    barbarianWallStartDays: settings.barbarianWallStartDays,
    barbarianWallMaxLevel: settings.barbarianWallMaxLevel,
    barbarianWallsRebuild: settings.barbarianWallsRebuild,
    keepPercent: settings.keepPercent,
    opensAt: instantToLocal(settings.opensAt ?? null),
    endsAt: instantToLocal(settings.endsAt ?? null),
  };
}

const INVITE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const INVITE_LENGTH = 10;

/** A random invite code without look-alike letters (no i, l, o, 0, 1). */
export function newInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(INVITE_LENGTH));
  return Array.from(bytes, (byte) => INVITE_ALPHABET[byte % INVITE_ALPHABET.length]).join('');
}

/** An instant as the value of a `datetime-local` field in the browser's time zone ("2026-11-07T18:00"). */
export function instantToLocal(instant: string | null): string {
  if (instant === null) {
    return '';
  }
  const date = new Date(instant);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A whole number in [min, max], or null. */
function whole(text: string, min: number, max: number): number | null {
  const value = Number(text);
  return text.trim() !== '' && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

/**
 * The request the wizard saves, or null while a value is out of range: the world form of the admin
 * page (pre-game: map size, barbarians and lords included) plus the walls switch and the victory
 * settings, which have their own cards there. The same ranges as `WorldSettingsUpdateRequest`. The
 * seed code goes along while one is in use; an empty one asks for a new map.
 */
export function setupToRequest(form: SetupForm, seedCode: string | null = null): WorldSettingsUpdate | null {
  const world = worldFromForm(form, true);
  const dominationPercent = whole(form.dominationPercent, 10, 100);
  const victoryHoldHours = whole(form.victoryHoldHours, 1, 720);
  const keepCount = whole(form.keepCount, 1, 12);
  if (world === null || dominationPercent === null || victoryHoldHours === null || keepCount === null) {
    return null;
  }
  return {
    ...world,
    barbarianWallsEnabled: form.barbarianWallsEnabled,
    victoryMode: form.victoryMode,
    dominationPercent,
    victoryHoldHours,
    keepCount,
    barbarianWallStartDays: form.barbarianWallStartDays,
    barbarianWallMaxLevel: form.barbarianWallMaxLevel,
    barbarianWallsRebuild: form.barbarianWallsRebuild,
    keepPercent: form.keepPercent,
    seedCode,
  };
}

/** A `datetime-local` value as an instant, or null for an empty field. */
export function localToInstant(text: string): string | null {
  if (text.trim() === '') {
    return null;
  }
  const time = new Date(text).getTime();
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/**
 * Every setting that some starting point changes, at a fresh world's value. Each starting point is
 * laid over these: it never leaves out what another one sets, so what an earlier choice has stored
 * (the lord guilds of ten of a co-op round, the short clock of a Blitz) doesn't stay behind.
 */
const freshValues = {
  mode: 'STANDARD',
  restStartHour: '23',
  restEndHour: '8',
  turnPace: 'TABLE',
  turnMinutes: '4',
  turnHours: '12, 20',
  turnLimit: '40',
  startLevel: 'VILLAGE',
  speed: '1',
  unitSpeed: '1',
  beginnerProtectionHours: '72',
  cancelWindowSeconds: '600',
  buildQueueSize: '5',
  buildQueueMax: '10',
  mapSpread: 'NORMAL',
  barbarianInitialCount: '30',
  barbarianWallsEnabled: false,
  npcLordCount: '4',
  npcDifficulty: 'NORMAL',
  npcGuildsEnabled: false,
  npcGuildMaxMembers: '3',
  npcBannersEnabled: false,
  guildsEnabled: false,
  guildMaxMembers: '10',
  guildStartTogether: true,
  nightBonusEnabled: false,
  tutorialEnabled: true,
  victoryMode: 'DOMINATION',
  dominationPercent: '60',
  victoryHoldHours: '48',
  soloMode: false,
} satisfies Partial<SetupForm>;

/** Only settings with a fresh value, so that a new one here is one every starting point sets. */
type PresetValues = Partial<Pick<SetupForm, keyof typeof freshValues>>;

/**
 * What each starting point sets on top of `freshValues`; Custom keeps what is stored. A map spread
 * brings its map size and noble range (`withSpread`); settings that no starting point changes keep
 * what is stored (archers off, morale on at 30 %, noble price +25 % on a fresh world).
 */
const presetValues: Record<Exclude<SetupPreset, 'custom'>, PresetValues> = {
  friends: {
    speed: '6',
    unitSpeed: '1',
    beginnerProtectionHours: '36',
    mapSpread: 'NORMAL',
    barbarianInitialCount: '30',
    npcLordCount: '4',
    npcDifficulty: 'NORMAL',
    npcGuildsEnabled: false,
    guildsEnabled: true,
    guildStartTogether: true,
    nightBonusEnabled: true,
    victoryMode: 'DOMINATION',
    dominationPercent: '60',
    victoryHoldHours: '48',
    soloMode: false,
  },
  long: {
    speed: '3',
    unitSpeed: '1',
    beginnerProtectionHours: '72',
    mapSpread: 'WIDE',
    barbarianInitialCount: '60',
    npcLordCount: '6',
    npcDifficulty: 'NORMAL',
    npcGuildsEnabled: true,
    npcGuildMaxMembers: '3',
    guildsEnabled: true,
    nightBonusEnabled: true,
    victoryMode: 'NONE',
    soloMode: false,
  },
  coop: {
    speed: '4',
    unitSpeed: '1',
    beginnerProtectionHours: '48',
    mapSpread: 'NORMAL',
    barbarianInitialCount: '50',
    npcLordCount: '20',
    npcDifficulty: 'HARD',
    npcGuildsEnabled: true,
    npcGuildMaxMembers: '10',
    npcBannersEnabled: true,
    guildsEnabled: true,
    guildMaxMembers: '4',
    guildStartTogether: true,
    nightBonusEnabled: true,
    victoryMode: 'DOMINATION',
    dominationPercent: '60',
    victoryHoldHours: '48',
    soloMode: false,
  },
  /**
   * 12-solo-and-allies §1, §3: you alone against the lords. The world sleeps while you are away,
   * so the lords keep no quiet hours (the server drops them in a solo world) and there is no night
   * bonus: both protect a real night, and a sleeping world already does.
   */
  solo: {
    speed: '4',
    unitSpeed: '1',
    beginnerProtectionHours: '48',
    mapSpread: 'NORMAL',
    barbarianInitialCount: '40',
    npcLordCount: '8',
    npcDifficulty: 'NORMAL',
    npcGuildsEnabled: true,
    npcGuildMaxMembers: '3',
    guildsEnabled: true,
    guildStartTogether: true,
    nightBonusEnabled: false,
    victoryMode: 'DOMINATION',
    dominationPercent: '60',
    victoryHoldHours: '48',
    soloMode: true,
  },
  /**
   * 02-game-rules §33: Friday evening to Sunday evening. The nights stand still, so there is no
   * night bonus; barbarian walls need days and nobody has the time for a tutorial.
   */
  blitz: {
    mode: 'BLITZ',
    restStartHour: '23',
    restEndHour: '8',
    startLevel: 'TOWN',
    speed: '48',
    unitSpeed: '0.4',
    beginnerProtectionHours: '3',
    cancelWindowSeconds: '60',
    buildQueueSize: '10',
    buildQueueMax: '20',
    mapSpread: 'CLOSE',
    barbarianInitialCount: '20',
    barbarianWallsEnabled: false,
    npcLordCount: '4',
    npcDifficulty: 'NORMAL',
    npcGuildsEnabled: false,
    guildsEnabled: true,
    guildStartTogether: true,
    nightBonusEnabled: false,
    tutorialEnabled: false,
    victoryMode: 'DOMINATION',
    dominationPercent: '60',
    victoryHoldHours: '2',
    soloMode: false,
  },
  /**
   * 02-game-rules §35: one turn is a day of the game, 40 of them an evening at a table or a few weeks by
   * the day. The queues hold a whole turn's orders; a night bonus, barbarian walls and the tutorial
   * need days that have hours.
   */
  turns: {
    mode: 'TURNS',
    turnPace: 'TABLE',
    turnMinutes: '4',
    turnHours: '12, 20',
    turnLimit: '40',
    startLevel: 'TOWN',
    speed: '2',
    unitSpeed: '1',
    beginnerProtectionHours: '120',
    buildQueueSize: '20',
    buildQueueMax: '30',
    mapSpread: 'CLOSE',
    barbarianInitialCount: '20',
    barbarianWallsEnabled: false,
    npcLordCount: '6',
    npcDifficulty: 'NORMAL',
    npcGuildsEnabled: false,
    guildsEnabled: true,
    guildStartTogether: true,
    nightBonusEnabled: false,
    tutorialEnabled: false,
    victoryMode: 'DOMINATION',
    dominationPercent: '60',
    victoryHoldHours: '48',
    soloMode: false,
  },
};

/** The coming Friday at 18:00 and the Sunday after it at 22:00, in the host's time zone. */
export function nextWeekend(nowMs: number): { opensAt: string; endsAt: string } {
  const opening = new Date(nowMs);
  const FRIDAY = 5;
  opening.setHours(18, 0, 0, 0);
  opening.setDate(opening.getDate() + ((FRIDAY - opening.getDay() + 7) % 7));
  if (opening.getTime() <= nowMs) {
    opening.setDate(opening.getDate() + 7);
  }
  const end = new Date(opening);
  end.setDate(end.getDate() + 2);
  end.setHours(22);
  return { opensAt: instantToLocal(opening.toISOString()), endsAt: instantToLocal(end.toISOString()) };
}

/** The invite code a fresh world starts with (`WorldSettings`), known to everybody who read the docs. */
export const DEFAULT_INVITE_CODE = 'change-me';

export function applyPreset(stored: SetupForm, preset: SetupPreset, nowMs: number): SetupForm {
  if (preset === 'custom') {
    return stored;
  }
  const values = { ...freshValues, ...presetValues[preset] };
  const form = { ...withSpread(stored, values.mapSpread), ...values, ...presetTimes(stored, preset, nowMs) };
  return preset === 'solo' ? withOwnInviteCode(form) : form;
}

/**
 * The opening and the end a starting point leaves in the form: a Blitz has its weekend, which goes
 * with it, and a world in turns has no end date. Times the host chose for another world stay.
 */
function presetTimes(stored: SetupForm, preset: SetupPreset, nowMs: number): Pick<SetupForm, 'opensAt' | 'endsAt'> {
  if (preset === 'blitz') {
    return nextWeekend(nowMs);
  }
  if (stored.mode === 'BLITZ') {
    return { opensAt: '', endsAt: '' };
  }
  return { opensAt: stored.opensAt, endsAt: preset === 'turns' ? '' : stored.endsAt };
}

/**
 * The solo world on a PC has nobody to invite: a fresh code instead of the well-known default, so
 * nobody else can register there. A code the host chose stays.
 */
function withOwnInviteCode(form: SetupForm): SetupForm {
  const code = form.inviteCode.trim();
  return code === '' || code === DEFAULT_INVITE_CODE ? { ...form, inviteCode: newInviteCode() } : form;
}

/**
 * The form a seed code fills in (02-game-rules §34). A code holds no dates: a Blitz gets the coming
 * weekend, and a round that isn't one loses the weekend of a stored Blitz. A world in turns has no end
 * date.
 */
export function applySeedCode(stored: SetupForm, preview: SeedCodePreview, nowMs: number): SetupForm {
  const form = setupFromSettings(preview.settings);
  const times =
    form.mode === 'BLITZ'
      ? weekendOf(preview.blitzMinutes, nowMs)
      : stored.mode === 'BLITZ'
        ? { opensAt: '', endsAt: '' }
        : { opensAt: stored.opensAt, endsAt: form.mode === 'TURNS' ? '' : stored.endsAt };
  const filled = { ...form, ...times };
  return filled.soloMode ? withOwnInviteCode(filled) : filled;
}

/**
 * A weekend of this many minutes: it ends on Sunday evening like every Blitz, so a shorter one opens
 * later. 0 = the code knows no length.
 */
function weekendOf(minutes: number, nowMs: number): { opensAt: string; endsAt: string } {
  const weekend = nextWeekend(nowMs);
  if (minutes === 0) {
    return weekend;
  }
  const opening = new Date(weekend.endsAt);
  opening.setMinutes(opening.getMinutes() - minutes);
  const end = new Date(weekend.endsAt);
  while (opening.getTime() <= nowMs) {
    opening.setDate(opening.getDate() + 7);
    end.setDate(end.getDate() + 7);
  }
  return { opensAt: instantToLocal(opening.toISOString()), endsAt: instantToLocal(end.toISOString()) };
}

/** What a seed code's map is made from; any other setting can change without moving a village. */
function mapOf(form: SetupForm): string {
  return [
    form.mapSpread,
    ...[form.mapSize, form.barbarianInitialCount, form.barbariansPerNewPlayer, form.npcLordCount].map(Number),
    form.barbarianWallsEnabled,
    form.victoryMode === 'KEEPS' ? Number(form.keepCount) : 'no keeps',
  ].join(' ');
}

/** Whether the form would make another map than the seed code it came from. */
export function mapDiffers(fromCode: SetupForm, form: SetupForm): boolean {
  return mapOf(fromCode) !== mapOf(form);
}

/** The facts a preset card shows: speed, protection, lords; the turns instead of the speed in turn mode. */
export function presetFacts(base: SetupForm, preset: SetupPreset) {
  const form = applyPreset(base, preset, 0);
  return {
    speed: form.speed,
    protectionHours: form.beginnerProtectionHours,
    lords: form.npcLordCount,
    turns: form.mode === 'TURNS' ? form.turnLimit : null,
  };
}

/**
 * The played hours between a Blitz's opening and its end as the form has them, one decimal at most
 * ("34"); null while they make no span. The nights are read in `zone`, the two times in the host's.
 */
export function playedHours(form: SetupForm, zone: string): number | null {
  const rest = restHoursOf(form, zone);
  const from = localToInstant(form.opensAt);
  const to = localToInstant(form.endsAt);
  if (rest === null || from === null || to === null) {
    return null;
  }
  const played = playedMs(rest, Date.parse(from), Date.parse(to));
  return played === null ? null : Math.round(played / 360_000) / 10;
}

/** Whether the form's end lies inside a night, where the server refuses it. */
export function endsInTheNight(form: SetupForm, zone: string): boolean {
  const rest = restHoursOf(form, zone);
  const end = localToInstant(form.endsAt);
  return form.mode === 'BLITZ' && rest !== null && end !== null && insideNight(rest, Date.parse(end));
}

/** The nights of the form, or null while an hour is not valid. */
export function restHoursOf(form: Pick<SetupForm, 'restStartHour' | 'restEndHour'>, zone: string): RestHours | null {
  const startHour = whole(form.restStartHour, 0, 23);
  const endHour = whole(form.restEndHour, 0, 23);
  return startHour === null || endHour === null ? null : { startHour, endHour, zone };
}

/**
 * When nobles can come at a speed, in real days: scaled from the NPC simulation at speed 3
 * (academy around day 12 to 15, 09-npc-lords §11). null for no or a bad speed.
 */
export function noblesFromDays(speedText: string): [number, number] | null {
  const speed = Number(speedText);
  if (!Number.isFinite(speed) || speed <= 0) {
    return null;
  }
  return [
    Math.max(1, Math.round(NOBLES_EARLIEST_DAY_AT_SPEED_1 / speed)),
    Math.max(1, Math.round(NOBLES_LATEST_DAY_AT_SPEED_1 / speed)),
  ];
}

/** The simulation's day 12 to 15 at speed 3, as days at speed 1. */
const NOBLES_EARLIEST_DAY_AT_SPEED_1 = 36;
const NOBLES_LATEST_DAY_AT_SPEED_1 = 45;
