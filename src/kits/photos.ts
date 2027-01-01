import type { UserError } from '../api.ts';
import { cleanName } from '../files/api.ts';
import type { KitPhoto } from './api.ts';

/** The photos of a kit all packed: what is changed of them, and where the names of its bags stand. Everything here is pure. */

export const MOST_PHOTOS = 2;

/** Where the inventory looks for a kit's photo in the hub's files. */
export const photoPath = (kitId: string, name: string): string => `inventory/kits/${kitId}/${cleanName(name)}`;

/** A change of a kit's photos, made on those it has now: the same ones when there is nothing to do. Null when it can't be made on them: the kit was changed elsewhere. */
export type PhotosChange = (now: KitPhoto[]) => KitPhoto[] | null;

const ifThere = (fileId: string, change: PhotosChange): PhotosChange => (now) => (now.some((photo) => photo.fileId === fileId) ? change(now) : null);

export const withTitle = (fileId: string, title: string | null): PhotosChange => ifThere(fileId, (now) => now.map((photo) => (photo.fileId === fileId ? { ...photo, title } : photo)));
/** One that is there already was added before, and only the answer was lost: it gets the title, and is not added twice. */
export const withPhoto = (photo: KitPhoto): PhotosChange => (now) => withTitle(photo.fileId, photo.title)(now) ?? (now.length < MOST_PHOTOS ? [...now, photo] : null);
/** One that is off already is as it was asked for, whoever took it off: it may have been this page, and only the answer was lost. */
export const withoutPhoto = (fileId: string): PhotosChange => (now) => ifThere(fileId, (all) => all.filter((photo) => photo.fileId !== fileId))(now) ?? now;

/** The middle of an outline, in percent of the photo's width and height. */
export function middleOf(path: string, { width, height }: Pick<KitPhoto, 'width' | 'height'>): [across: number, down: number] {
  const numbers = (path.match(/-?[\d.]+/g) ?? []).map(Number);
  const middle = (side: number, whole: number) => {
    const all = numbers.filter((_, i) => i % 2 === side);
    const at = (Math.min(...all) + Math.max(...all)) / 2;
    return Math.min(100, Math.max(0, Math.round((at / whole) * 1000) / 10));
  };
  return [middle(0, width), middle(1, height)];
}

const SENTENCES: Record<string, string> = {
  NOT_FOUND: 'The kit is not in the hub any more.',
  KIT_CHANGED: 'The kit is being changed elsewhere right now. Please try again.',
  TOO_MANY: 'A kit has at most two photos.',
  INVALID_FILE: 'The inventory can’t use this file: a kit’s photo is in the folder inventory of the hub’s files.',
  INVALID_SIZE: 'The photo is too large: a side of it has at most 30,000 pixels.',
  INVALID_OUTLINE: 'An outline does not fit its photo. Ask Claude to trace the bags again.',
  NO_SUCH_BAG: 'An outline is of a bag that is not in the kit any more. Ask Claude to trace the bags again.',
  NAME_USED_TWICE: 'A bag has two outlines on one photo. Ask Claude to trace the bags again.',
};

/** An error of the service about the photos as a sentence for the owner; one this app does not know stays as it came. */
export const inWords = (error: UserError): UserError => ({ ...error, message: SENTENCES[error.code] ?? error.message });
