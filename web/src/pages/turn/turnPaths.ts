/** `?summary=14` on any page opens what turn 14 brought (`TurnSummarySheet`). */
export const SUMMARY_PARAM = 'summary';

/** The turn a URL asks the summary of; undefined for none or nonsense. */
export function summaryFromSearch(params: URLSearchParams): number | undefined {
  const text = params.get(SUMMARY_PARAM);
  if (text === null || !/^\d{1,5}$/.test(text)) {
    return undefined;
  }
  const turn = Number(text);
  return turn > 0 ? turn : undefined;
}

/** The current page's search with the summary of `turn` open, for a link that stays on the page. */
export function withSummary(params: URLSearchParams, turn: number): string {
  const next = new URLSearchParams(params);
  next.set(SUMMARY_PARAM, String(turn));
  return `?${next.toString()}`;
}

/** The current page's search with the summary closed. */
export function withoutSummary(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete(SUMMARY_PARAM);
  return next;
}
