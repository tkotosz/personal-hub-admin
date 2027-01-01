import { graphql, type UserError } from '../api.ts';
import { downloadFile } from '../files/api.ts';

type Files = { original: { id: string; mediaType: string } | null; large: { id: string } | null };

/** What every browser draws. Of the others (HEIC, a camera's raw file) the hub makes a large picture. */
const DRAWN = /^image\/(jpeg|png|gif|webp|avif)$/;
const LOOK_AGAIN = 3000;
const LOOKS = 20;

/**
 * The bytes of a photo as it was taken, or as it was edited. One that browsers can't draw comes as its large picture, which is made now
 * if there is none: that takes the hub some seconds. `onWait` is told that nothing is loaded meanwhile.
 */
export async function loadOriginal(token: string, photoId: string, signal?: AbortSignal, onWait?: () => void): Promise<Blob> {
  let { original, large } = await filesOf(token, photoId);
  if (original !== null && DRAWN.test(original.mediaType)) return downloadFile(token, original.id, signal);
  if (original !== null && large === null) {
    onWait?.();
    await makeLargePicture(token, photoId);
    for (let looks = 0; large === null && looks < LOOKS; looks++) {
      await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN));
      signal?.throwIfAborted();
      ({ large } = await filesOf(token, photoId));
    }
  }
  if (large === null) throw new Error('There is no picture of this photo.');
  return downloadFile(token, large.id, signal);
}

async function filesOf(token: string, id: string): Promise<Files> {
  const { photo } = await graphql<{ photo: Files | null }>(token, 'query PhotoFiles($id: ID!) { photo(id: $id) { original { id mediaType } large { id } } }', { id });
  return photo ?? { original: null, large: null };
}

async function makeLargePicture(token: string, id: string): Promise<void> {
  const { makeLargePictures } = await graphql<{ makeLargePictures: { userErrors: UserError[] } }>(
    token,
    'mutation MakeLargePicture($id: ID!) { makeLargePictures(input: { photoIds: [$id] }) { userErrors { path code message } } }',
    { id },
  );
  if (makeLargePictures.userErrors.length > 0) throw new Error(makeLargePictures.userErrors.map((e) => e.message).join(' '));
}
