import type { UserError } from '../api.ts';

/**
 * The hub's answer to a choice of a main photo of a day or an outing (null takes the choice back). The photo may not be among those
 * shown any more: the hub suggests others by now, or they were chosen on another device. Then the page is loaded again, and the error says so.
 */
export async function choosingMain<A extends { userErrors: UserError[] }>(
  what: 'day' | 'outing',
  photoId: string | null,
  choose: () => Promise<A>,
  mainOf: (answer: A) => string | null | undefined,
  reload: () => Promise<unknown>,
): Promise<A> {
  const answer = await choose();
  const { userErrors } = answer;
  const isShown = userErrors.length === 0 ? photoId === null || mainOf(answer) === photoId : !userErrors.some(({ code }) => code === 'NOT_OF_DAY' || code === 'NOT_OF_OUTING');
  if (isShown) return answer;
  await reload();
  throw new Error(`That photo is not among those shown of this ${what} any more. To make it the main one, choose it for the page first.`);
}
