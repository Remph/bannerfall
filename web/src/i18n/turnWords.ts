import type { Language } from './language';

/**
 * The few words every time is written with in a world in turns. Apart from the big dictionaries,
 * because the format functions take only the language, and both languages are small enough to load.
 */
export interface TurnWords {
  thisTurn: string;
  nextTurn: string;
  /** What is still to come, beside the turn it comes in: "in 2 turns". */
  inTurns: (count: number) => string;
  /** The turn something happens or happened in, as part of a sentence: "arrives in turn 17". */
  inTurn: (turn: number) => string;
  /** The turn by its name, as a heading. */
  turn: (turn: number) => string;
  /** Hours and minutes of the game's clock. */
  hours: (time: string) => string;
  /** How long a way is, in turns: the full ones it takes at least. */
  under: string;
  over: (turns: number) => string;
}

export const turnWords: Record<Language, TurnWords> = {
  en: {
    thisTurn: 'this turn',
    nextTurn: 'next turn',
    inTurns: (count) => `in ${count} turns`,
    inTurn: (turn) => `in turn ${turn}`,
    turn: (turn) => `Turn ${turn}`,
    hours: (time) => `${time} h`,
    under: 'under a turn',
    over: (turns) => (turns === 1 ? 'over a turn' : `over ${turns} turns`),
  },
  de: {
    thisTurn: 'diese Runde',
    nextTurn: 'nächste Runde',
    inTurns: (count) => `in ${count} Runden`,
    inTurn: (turn) => `in Runde ${turn}`,
    turn: (turn) => `Runde ${turn}`,
    hours: (time) => `${time} h`,
    under: 'unter einer Runde',
    over: (turns) => (turns === 1 ? 'über eine Runde' : `über ${turns} Runden`),
  },
};
