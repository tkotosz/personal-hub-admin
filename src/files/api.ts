import { graphql, NotAllowed, SessionExpired, type UserError } from '../api.ts';

/** A file in the platform's files service (contract/files.md). */
export type HubFile = {
  id: string;
  path: string;
  folder: string;
  name: string;
  size: number;
  mediaType: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  /** False for a deleted file moved out of the hub's Drive folder or deleted for good in Drive by hand. */
  restorable: boolean;
};

/** What an upload answers: less than the API's file (no name, no folder; both are in the path). */
export type UploadedFile = Pick<HubFile, 'id' | 'path' | 'size' | 'mediaType' | 'createdAt' | 'updatedAt'>;

/** An upload that must not replace anything found a file at its path. */
export class AlreadyThere extends Error {}

export type FilePage = {
  nodes: HubFile[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  totalCount: number;
};

export type Folder = { name: string; fileCount: number; size: number };

/** A folder or a directory below one, with what is directly in it. */
export type Directory = {
  path: string;
  name: string;
  directories: { path: string; name: string }[];
  files: FilePage;
};

export type DriveStatus = {
  storage: 'google-drive' | 'local-disk' | string;
  connected: boolean;
  account: string | null;
  connectedAt: string | null;
  lastError: string | null;
  /** When the hub's Drive folder was last scanned for changes made by hand, and what changed. */
  lastScanAt: string | null;
  lastScan: DriveScan | null;
};

export type DriveScan = { added: number; moved: number; removed: number; restored: number; skipped: number };

type FilePayload = { file: HubFile | null; userErrors: UserError[] };
type DirectoryPayload = { directory: { path: string } | null; userErrors: UserError[] };

const FIELDS = 'id path folder name size mediaType createdAt updatedAt deletedAt restorable';
const PAGE = `nodes { ${FIELDS} } pageInfo { hasNextPage endCursor } totalCount`;
const DRIVE = 'storage connected account connectedAt lastError lastScanAt lastScan { added moved removed restored skipped }';

export async function listFolders(token: string): Promise<Folder[]> {
  return (await graphql<{ folders: Folder[] }>(token, 'query Folders { folders { name fileCount size } }')).folders;
}

/** A directory's subdirectories (empty ones too) and files, both by name; null when it does not exist. */
export async function getDirectory(token: string, path: string, after: string | null): Promise<Directory | null> {
  const data = await graphql<{ directory: Directory | null }>(
    token,
    `query Directory($path: String!, $after: String) { directory(path: $path) { path name directories { path name } files(first: 50, after: $after) { ${PAGE} } } }`,
    { path, after },
  );
  return data.directory;
}

/** Makes a directory (and the ones above it), an empty folder in Drive too; existing is fine. */
export async function createDirectory(token: string, path: string): Promise<DirectoryPayload> {
  const data = await graphql<{ createDirectory: DirectoryPayload }>(
    token,
    `mutation CreateDirectory($path: String!) { createDirectory(path: $path) { directory { path } userErrors { path code message } } }`,
    { path },
  );
  return data.createDirectory;
}

/** `photos/2026/june` → Photos, then each directory down to it, with its path. */
export function breadcrumbs(path: string): { name: string; path: string }[] {
  const parts = cleanPath(path).split('/').filter((part) => part !== '');
  return parts.map((name, index) => ({ name, path: parts.slice(0, index + 1).join('/') }));
}

/** `inbox/a.txt` → `a.txt` */
export const nameOf = (filePath: string): string => filePath.slice(filePath.lastIndexOf('/') + 1);

/** The directory a file is in: `photos/2026/a.jpg` → `photos/2026`. */
export function directoryOf(filePath: string): string {
  const slash = filePath.lastIndexOf('/');
  return slash === -1 ? filePath : filePath.slice(0, slash);
}

/** `/photos//2026/` → `photos/2026`: no leading, trailing or doubled slashes. */
export function cleanPath(path: string): string {
  return path
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .join('/');
}

/** A name typed for a new folder, below the current directory (or a folder at the top). */
export function childPath(directory: string | null, name: string): string {
  const child = cleanPath(name);
  return directory === null ? child : cleanPath(`${directory}/${child}`);
}

/** Newest first; deleted files are left out. */
export async function listFiles(token: string, folder: string | null, after: string | null): Promise<FilePage> {
  const data = await graphql<{ files: FilePage }>(
    token,
    `query Files($folder: String, $after: String) { files(folder: $folder, first: 50, after: $after) { ${PAGE} } }`,
    { folder, after },
  );
  return data.files;
}

/** Soft-deleted files, restorable for 30 days. */
export async function listDeletedFiles(token: string): Promise<FilePage> {
  return (await graphql<{ deletedFiles: FilePage }>(token, `query DeletedFiles { deletedFiles(first: 100) { ${PAGE} } }`)).deletedFiles;
}

export async function getFile(token: string, id: string): Promise<HubFile | null> {
  return (await graphql<{ file: HubFile | null }>(token, `query File($id: ID!) { file(id: $id) { ${FIELDS} } }`, { id })).file;
}

const fileMutation = async (token: string, name: 'deleteFile' | 'restoreFile', id: string): Promise<FilePayload> => {
  const operation = `${name[0].toUpperCase()}${name.slice(1)}`;
  const data = await graphql<Record<string, FilePayload>>(
    token,
    `mutation ${operation}($id: ID!) { ${name}(id: $id) { file { ${FIELDS} } userErrors { path code message } } }`,
    { id },
  );
  return data[name];
};

export const deleteFile = (token: string, id: string) => fileMutation(token, 'deleteFile', id);

/** Moves or renames a file to `to`, a full path (`documents/2026/invoice.pdf`); it keeps its id. An existing file at `to` is refused (CONFLICT). */
export async function moveFile(token: string, id: string, to: string): Promise<FilePayload> {
  const data = await graphql<{ moveFile: FilePayload }>(
    token,
    `mutation MoveFile($id: ID!, $to: String!) { moveFile(id: $id, to: $to) { file { ${FIELDS} } userErrors { path code message } } }`,
    { id, to },
  );
  return data.moveFile;
}
export const restoreFile = (token: string, id: string) => fileMutation(token, 'restoreFile', id);

export async function getDrive(token: string): Promise<DriveStatus> {
  return (await graphql<{ drive: DriveStatus }>(token, `query Drive { drive { ${DRIVE} } }`)).drive;
}

/**
 * Scans the hub's Drive folder now for what was changed there by hand (the files service does
 * it every hour too): files added, moved, trashed, deleted or moved out, taken out of the trash.
 */
export async function scanDrive(token: string): Promise<DriveScan & { userErrors: UserError[] }> {
  const data = await graphql<{ scanDrive: { added: HubFile[]; moved: number; removed: number; restored: number; skipped: number; userErrors: UserError[] } }>(
    token,
    `mutation ScanDrive { scanDrive { added { id } moved removed restored skipped userErrors { path code message } } }`,
  );
  const { added, ...rest } = data.scanDrive;
  return { added: added.length, ...rest };
}

/** `wornways/videos/a b.mp4` → `wornways/videos/a%20b.mp4`: each segment encoded, the slashes kept. */
export function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

/** The files service's error answer (`{ error, message }`), or the HTTP status. */
async function failure(response: Response): Promise<Error> {
  if (response.status === 401) return new SessionExpired();
  if (response.status === 403) {
    const body = (await response.json().catch(() => null)) as { error?: string; message?: string } | null;
    // login-check refuses another account; files refuses a folder: both are 403.
    return body?.message !== undefined ? new Error(body.message) : new NotAllowed();
  }
  const body = (await response.json().catch(() => null)) as { message?: string } | null;
  return new Error(body?.message ?? `HTTP ${response.status}`);
}

/**
 * Uploads one file to `path` through the file route (the proxy asks login-check first, then
 * hands the request to the files service). XMLHttpRequest rather than fetch: it reports upload
 * progress, and the browser streams the file from disk either way. A file already at `path` is
 * replaced, or with `replace` false left alone (`AlreadyThere`).
 */
export function uploadFile(token: string, path: string, file: File, onProgress: (fraction: number) => void, replace = true): Promise<UploadedFile> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', `/files/${encodePath(path)}`);
    request.setRequestHeader('authorization', `Bearer ${token}`);
    request.setRequestHeader('content-type', file.type === '' ? 'application/octet-stream' : file.type);
    if (!replace) request.setRequestHeader('if-none-match', '*');
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onerror = () => reject(new Error('Upload failed: no connection'));
    request.onload = () => {
      if (request.status === 200 || request.status === 201) {
        resolve(JSON.parse(request.responseText) as UploadedFile);
        return;
      }
      if (request.status === 412) return reject(new AlreadyThere(`There is a file at ${path} already.`));
      void failure(new Response(request.responseText, { status: request.status })).then(reject);
    };
    request.send(file);
  });
}

/** A file's own name as one part of a path: without slashes, and not hidden. */
export const cleanName = (name: string): string => name.replace(/[/\\]/g, '-').replace(/^\.+/, '').trim() || 'file';

/** `scan.pdf` → `scan (2).pdf` */
export function numbered(path: string, n: number): string {
  if (n === 1) return path;
  const dot = path.lastIndexOf('.');
  const end = dot > path.lastIndexOf('/') + 1 ? dot : path.length;
  return `${path.slice(0, end)} (${n})${path.slice(end)}`;
}

const MOST_OF_ONE_NAME = 20;

/** Uploads a file beside those that are there: one with a name already taken gets a number, and replaces nothing. */
export async function uploadBeside(token: string, path: string, file: File, onProgress: (fraction: number) => void, n = 1): Promise<UploadedFile> {
  try {
    return await uploadFile(token, numbered(path, n), file, onProgress, false);
  } catch (error) {
    if (error instanceof AlreadyThere && n < MOST_OF_ONE_NAME) return uploadBeside(token, path, file, onProgress, n + 1);
    throw error;
  }
}

/** The file's bytes, through the file route, as a blob (to play, show or save). `onProgress` is told how much of it is there, 0 to 1. */
export const downloadFile = (token: string, id: string, signal?: AbortSignal, onProgress?: (share: number) => void): Promise<Blob> => download(token, `/ids/${encodeURIComponent(id)}`, signal, onProgress);

/** The same by the file's path. */
export const downloadPath = (token: string, path: string): Promise<Blob> => download(token, `/files/${encodePath(path)}`);

/** What is at an address of this host that needs the login. */
export async function download(token: string, address: string, signal?: AbortSignal, onProgress?: (share: number) => void): Promise<Blob> {
  const response = await fetch(address, { headers: { authorization: `Bearer ${token}` }, signal });
  if (!response.ok) throw await failure(response);
  const size = Number(response.headers.get('content-length'));
  if (onProgress === undefined || response.body === null || size === 0) return response.blob();
  let loaded = 0;
  const counted = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(part, out) {
      loaded += part.length;
      onProgress(loaded / size);
      out.enqueue(part);
    },
  });
  return new Response(response.body.pipeThrough(counted), { headers: response.headers }).blob();
}

/** 3165708 → "3.0 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/** What the browser can show in the page itself. */
export function previewKind(mediaType: string): 'video' | 'image' | 'audio' | null {
  if (mediaType.startsWith('video/')) return 'video';
  if (mediaType.startsWith('image/')) return 'image';
  if (mediaType.startsWith('audio/')) return 'audio';
  return null;
}
