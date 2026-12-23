/** [12, 20] → "12:00 and 20:00", the hours a world in turns runs its turn at. */
export function hoursText(hours: readonly number[], and: string): string {
  const times = [...hours].sort((a, b) => a - b).map((hour) => `${String(hour).padStart(2, '0')}:00`);
  return times.length < 2 ? times.join('') : `${times.slice(0, -1).join(', ')} ${and} ${times.at(-1)}`;
}

/** "12, 20" → [12, 20]; null unless it is one to four different hours of a day. */
export function parseTurnHours(text: string): number[] | null {
  const parts = text
    .split(/[\s,;]+/)
    .map((part) => part.replace(/:00$/, ''))
    .filter((part) => part !== '');
  const hours = [...new Set(parts.map((part) => (/^\d{1,2}$/.test(part) ? Number(part) : -1)))].sort((a, b) => a - b);
  return hours.length >= 1 && hours.length <= 4 && hours.every((hour) => hour >= 0 && hour <= 23) ? hours : null;
}
