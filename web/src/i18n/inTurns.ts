import type { Dictionary } from './en';
import type { Language } from './language';

/**
 * The texts a world in turns says its own way (02-game-rules §35): "one turn" where other worlds
 * say "24 hours", "lands {when}" where they say "lands at {time}". They lie over the texts of the
 * language (`turns-en.ts`, `turns-de.ts`), so no page asks which world it is in. A chunk of their own:
 * only a world in turns downloads them.
 */
export type TurnTexts = TextsOver<Dictionary>;

type TextsOver<T> = {
  [Key in keyof T]?: T[Key] extends string | readonly unknown[] | ((...args: never[]) => unknown)
    ? T[Key]
    : TextsOver<T[Key]>;
};

const loaders: Record<Language, () => Promise<TurnTexts>> = {
  en: () => import('./turns-en').then((module) => module.turnsEn),
  de: () => import('./turns-de').then((module) => module.turnsDe),
};

export function loadTurnTexts(language: Language): Promise<TurnTexts> {
  return loaders[language]();
}

function isGroup(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function laidOver(base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const below = base[key];
    merged[key] = isGroup(value) && isGroup(below) ? laidOver(below, value) : value;
  }
  return merged;
}

/** The dictionary with the texts of a world in turns over it. */
export function inTurns(base: Dictionary, over: TurnTexts): Dictionary {
  // the types of `over` are the dictionary's own, so what comes out has its shape
  return laidOver(base, over) as unknown as Dictionary;
}
