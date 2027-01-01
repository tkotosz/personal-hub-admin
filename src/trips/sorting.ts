import type { Photo } from '../photos/api.ts';

/** As many as the service takes for a day or an outing. */
export const MOST = 200;

/** What was said of the photos of a day, by id: the ones on the page, and the ones that don't belong there. */
export type Said = { picked: ReadonlySet<string>; passed: ReadonlySet<string> };
/** What a deck is made of: the photos nothing was said of yet, or the ones on the page. */
export type Pile = 'rest' | 'chosen';
export type Choice = 'yes' | 'no' | 'maybe';

/** A deck on the way through its pile: the photos by id, and how far it is. The maybes come again when it is through: another round. */
export type Deck = { round: number; cards: string[]; at: number; maybes: string[] };
/** The deck, and how it was before each choice, the last one last. */
export type Sorting = { deck: Deck; before: { deck: Deck; said: Said }[] };

/** The photos of a pile. Videos are in none: the hub can't play them yet. */
export function pileOf(pile: Pile, photos: Photo[], { picked, passed }: Said): string[] {
  const isIn = pile === 'chosen' ? (id: string) => picked.has(id) : (id: string) => !picked.has(id) && !passed.has(id);
  return photos.filter((p) => p.kind === 'PHOTO' && isIn(p.id)).map((p) => p.id);
}

export const sortingOf = (cards: string[]): Sorting => ({ deck: { round: 0, cards, at: 0, maybes: [] }, before: [] });

/** The photo on top; null when the deck is through. */
export const topOf = ({ cards, at }: Deck): string | null => cards[at] ?? null;

/** The photos that come next, of the maybes too when they are all that is left. */
export const comingOf = ({ cards, at, maybes }: Deck, most: number): string[] => [...cards.slice(at + 1), ...maybes].slice(0, most);

export const hasRoom = (said: Said): boolean => said.picked.size < MOST;

/** Another choice for the photo on top. */
export function decided(sorting: Sorting, said: Said, choice: Choice): { sorting: Sorting; said: Said } {
  const { deck } = sorting;
  const top = topOf(deck);
  if (top === null || (choice === 'yes' && !said.picked.has(top) && !hasRoom(said))) return { sorting, said };
  const before = [...sorting.before, { deck, said }];
  const maybes = choice === 'maybe' ? [...deck.maybes, top] : deck.maybes;
  const isThrough = deck.at + 1 >= deck.cards.length;
  return {
    sorting: { before, deck: isThrough && maybes.length > 0 ? { round: deck.round + 1, cards: maybes, at: 0, maybes: [] } : { ...deck, at: deck.at + 1, maybes } },
    said: choice === 'maybe' ? said : { picked: changed(said.picked, top, choice === 'yes'), passed: changed(said.passed, top, choice === 'no') },
  };
}

/** The last choice taken back; null when there is none. */
export function undone({ before }: Sorting): { sorting: Sorting; said: Said } | null {
  const last = before.at(-1);
  return last === undefined ? null : { sorting: { deck: last.deck, before: before.slice(0, -1) }, said: last.said };
}

/** A tap on a photo in the grid: on the page or not. One that is taken away there was not passed over. */
export function turned(said: Said, id: string): Said {
  if (said.picked.has(id)) return { ...said, picked: changed(said.picked, id, false) };
  return hasRoom(said) ? { picked: changed(said.picked, id, true), passed: changed(said.passed, id, false) } : said;
}

/** The same set when nothing changes, so nothing is saved. */
function changed(set: ReadonlySet<string>, id: string, isIn: boolean): ReadonlySet<string> {
  if (set.has(id) === isIn) return set;
  return isIn ? new Set([...set, id]) : new Set([...set].filter((other) => other !== id));
}
