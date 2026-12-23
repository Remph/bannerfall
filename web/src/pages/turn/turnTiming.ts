import type { TurnInfo } from '../../api/queries/turn';
import { parseTurnHours } from './turnHours';

export type TurnPace = TurnInfo['pace'];
export const turnPaces: readonly TurnPace[] = ['TABLE', 'DAILY'];

/** How the turns are timed, as text in the fields: the wizard, the World tab and the host's controls share it. */
export interface TurnTiming {
  turnPace: TurnPace;
  /** At a table: the minutes of a turn. */
  turnMinutes: string;
  /** By the day: the hours it runs at, "12, 20". */
  turnHours: string;
  /** The world ends after this many turns; 0 = no end. */
  turnLimit: string;
}

/** The same limits as the server's. */
export const parseTurnMinutes = (text: string) => whole(text, 1, 60);
export const parseTurnLimit = (text: string) => whole(text, 0, 500);

/** The four values to send, or null while one is not valid. */
export function parseTurnTiming(
  timing: TurnTiming,
): { turnPace: TurnPace; turnMinutes: number; turnHours: number[]; turnLimit: number } | null {
  const turnMinutes = parseTurnMinutes(timing.turnMinutes);
  const turnHours = parseTurnHours(timing.turnHours);
  const turnLimit = parseTurnLimit(timing.turnLimit);
  return turnMinutes === null || turnHours === null || turnLimit === null
    ? null
    : { turnPace: timing.turnPace, turnMinutes, turnHours, turnLimit };
}

/**
 * Another pace. What does not parse in the field that goes away gets its preset back: it would keep
 * Save off with nothing on the screen to say why.
 */
export function withPace(timing: TurnTiming, turnPace: TurnPace): Partial<TurnTiming> {
  return {
    turnPace,
    ...(turnPace !== 'TABLE' && parseTurnMinutes(timing.turnMinutes) === null ? { turnMinutes: '4' } : {}),
    ...(turnPace !== 'DAILY' && parseTurnHours(timing.turnHours) === null ? { turnHours: '12, 20' } : {}),
  };
}

function whole(text: string, min: number, max: number): number | null {
  const value = Number(text);
  return /^\d+$/.test(text.trim()) && value >= min && value <= max ? value : null;
}

const HOURS_PER_TURN = 24;

/** A number of hours in a field as turns: "120" → "5", "36" → "1.5". What is no number stays as it is. */
export function hoursToTurns(hours: string): string {
  return hours.trim() === '' || Number.isNaN(Number(hours))
    ? hours
    : String(Math.round((Number(hours) / HOURS_PER_TURN) * 100) / 100);
}

/** The other way, for what the host types: "5" → "120". */
export function turnsToHours(turns: string): string {
  return turns.trim() === '' || Number.isNaN(Number(turns))
    ? turns
    : String(Math.round(Number(turns) * HOURS_PER_TURN));
}
