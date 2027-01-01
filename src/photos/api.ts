import { graphql, type UserError } from '../api.ts';
import { download } from '../files/api.ts';

/** A photo or a video in the owner's Google Photos: its thumbnail and the link that opens it there. */
export type Photo = {
  id: string;
  link: string;
  fileName: string;
  kind: 'PHOTO' | 'VIDEO';
  takenAt: string;
  description: string | null;
  durationSeconds: number | null;
  /** Where its small picture is (WebP, at most 400 pixels), which needs the login; null when none could be made. */
  thumbnailPath: string | null;
};

export type PhotoPage = {
  nodes: Photo[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  totalCount: number;
};

/** Moments as ISO texts, `to` exclusive. */
export type PhotoFilter = { from?: string; to?: string; person?: string; text?: string; kind?: Photo['kind'] };

/** `month` is `2026-07`, in UTC. */
export type PhotoMonth = { month: string; count: number };

export type PhotoImport = {
  id: string;
  directory: string;
  requestedAt: string;
  finishedAt: string | null;
  parts: number;
  partsRead: number;
  failedParts: { path: string; problem: string }[];
  newPhotos: number;
  photos: number;
  withoutThumbnail: number;
  leftOver: string[] | null;
};

const IMPORT = 'id directory requestedAt finishedAt parts partsRead failedParts { path problem } newPhotos photos withoutThumbnail leftOver';

/** A small picture, given its address. That never gets another picture, so the browser keeps it. */
export const loadThumbnail = (token: string, path: string, signal?: AbortSignal): Promise<Blob> => download(token, path, signal);

/** The latest taken first. */
export async function listPhotos(token: string, filter: PhotoFilter, first: number, after: string | null): Promise<PhotoPage> {
  const data = await graphql<{ photos: PhotoPage }>(
    token,
    `query Photos($first: Int, $after: String, $filter: PhotoFilterInput) {
      photos(first: $first, after: $after, filter: $filter) {
        nodes { id link fileName kind takenAt description durationSeconds thumbnailPath }
        pageInfo { hasNextPage endCursor } totalCount
      }
    }`,
    { first, after, filter },
  );
  return data.photos;
}

/** The months that have photos, the latest first, and the latest imports. */
export async function getOverview(token: string): Promise<{ photoMonths: PhotoMonth[]; photoImports: PhotoImport[] }> {
  return graphql(token, `query PhotosOverview { photoMonths { month count } photoImports(first: 5) { ${IMPORT} } }`);
}

export async function importPhotos(token: string, directory: string): Promise<{ import: PhotoImport | null; userErrors: UserError[] }> {
  const data = await graphql<{ importPhotos: { import: PhotoImport | null; userErrors: UserError[] } }>(
    token,
    `mutation ImportPhotos($directory: String!) {
      importPhotos(input: { directory: $directory }) { import { ${IMPORT} } userErrors { path code message } }
    }`,
    { directory },
  );
  return data.importPhotos;
}

/** `2026-07` → its first moment and the first of the next month, in UTC. */
export function monthRange(month: string): { from: string; to: string } {
  const [year, number] = month.split('-').map(Number);
  return { from: new Date(Date.UTC(year, number - 1, 1)).toISOString(), to: new Date(Date.UTC(year, number, 1)).toISOString() };
}
