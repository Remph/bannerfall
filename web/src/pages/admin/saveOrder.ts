import { ApiError } from '../../api/errors';

/**
 * Saves the world settings of a form that also holds the end date, which has its own request and
 * goes out after them. New hours for the nights of a Blitz can lie around the stored end, which the
 * server refuses (END_IN_THE_NIGHT) although the form moves that end as well: then the stored one is
 * cleared first.
 */
export async function saveBesideTheEnd({
  save,
  clearEnd,
  endChanges,
}: {
  save: () => Promise<unknown>;
  clearEnd: () => Promise<unknown>;
  endChanges: boolean;
}): Promise<void> {
  try {
    await save();
  } catch (error) {
    if (!endChanges || !(error instanceof ApiError) || error.code !== 'END_IN_THE_NIGHT') {
      throw error;
    }
    await clearEnd();
    await save();
  }
}
