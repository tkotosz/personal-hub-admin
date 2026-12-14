import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useApi } from './useApi.ts';
import { startDriveConnect, takeDriveCallback } from './drive.ts';
import {
  breadcrumbs,
  childPath,
  cleanPath,
  connectGoogleDrive,
  createDirectory,
  deleteFile,
  directoryOf,
  disconnectGoogleDrive,
  downloadFile,
  formatSize,
  getDirectory,
  getDrive,
  getFile,
  listDeletedFiles,
  listFolders,
  moveFile,
  previewKind,
  restoreFile,
  scanDrive,
  uploadFile,
  type Directory,
  type DriveStatus,
  type DriveScan,
  type Folder,
  type HubFile,
} from './files.ts';
import { createShare, EXPIRY_CHOICES } from './shares.ts';

type Props = { token: string; driveClientId: string; onSessionExpired: () => void };

const RETENTION_DAYS = 30;

/**
 * The screen's place in the address bar: `/browse?path=…&file=…&upload=1`. `path` is the folder
 * or directory shown (none: the list of folders); `folder=` is read too, from older links.
 */
function readLocation() {
  const params = new URLSearchParams(location.search);
  const path = params.get('path') ?? params.get('folder');
  return { path: path === null || cleanPath(path) === '' ? null : cleanPath(path), file: params.get('file'), upload: params.get('upload') === '1' };
}

function writeLocation(next: { path: string | null; file: string | null }) {
  const params = new URLSearchParams();
  if (next.path !== null) params.set('path', next.path);
  if (next.file !== null) params.set('file', next.file);
  const query = params.toString();
  history.replaceState(null, '', `/browse${query === '' ? '' : `?${query}`}`);
}

/** Saves a blob under a file name (the browser's download). */
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * The platform's files as a folder browser: the folders, then a folder's (or directory's)
 * subdirectories, empty ones too, and its files; new folders, upload into the directory shown,
 * open (play or show), download, share, delete and restore, and the connection to Google Drive. Bytes go through the file route (`/files/…`, `/ids/…`,
 * behind login-check); the list through GraphQL.
 */
export function FilesScreen({ token, driveClientId, onSessionExpired }: Props) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const initial = useRef(readLocation());
  // The directory shown; null: the list of folders.
  const [path, setPath] = useState<string | null>(initial.current.path);
  const [folders, setFolders] = useState<Folder[] | null>(null);
  const [directory, setDirectory] = useState<(Directory & { missing?: boolean }) | null>(null);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<HubFile[]>([]);
  const [drive, setDrive] = useState<DriveStatus | null>(null);
  const [opened, setOpened] = useState<{ file: HubFile; url: string | null } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  /** The file being moved, with the new path as typed (it starts as the current one). */
  const [moving, setMoving] = useState<{ fileId: string; to: string } | null>(null);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [uploadFolder, setUploadFolder] = useState(initial.current.path ?? '');
  const [chosen, setChosen] = useState<File[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The file whose "Share" choices are open, and the link made for it.
  const [sharing, setSharing] = useState<{ fileId: string; url: string | null } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const reload = useCallback(
    () =>
      run(async () => {
        const [current, all, removed, connection] = await Promise.all([
          path === null ? Promise.resolve(null) : getDirectory(token, path, null),
          listFolders(token),
          listDeletedFiles(token),
          getDrive(token),
        ]);
        // A directory that does not exist (yet): shown empty, ready for an upload into it (Claude's
        // upload links name new folders too); uploading makes it.
        setDirectory(
          path !== null && current === null
            ? { path, name: path.slice(path.lastIndexOf('/') + 1), directories: [], files: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null }, totalCount: 0 }, missing: true }
            : current,
        );
        setFolders(all);
        setDeleted(removed.nodes);
        setDrive(connection);
      }),
    [run, token, path],
  );
  useEffect(() => void reload(), [reload]);

  // Coming back from Google's consent screen: hand the code to the files service.
  useEffect(() => {
    const answer = takeDriveCallback();
    if (answer === null) return;
    if ('error' in answer) {
      setError(answer.error);
      return;
    }
    void (async () => {
      const result = await run(() => connectGoogleDrive(token, answer.code, answer.redirectUri, answer.codeVerifier));
      if (succeeded(result)) {
        setNotice('Google Drive is connected.');
        await reload();
      }
    })();
    // Once, at start.
  }, []);

  /** Shows one file: plays or shows it when the browser can, otherwise offers the download. */
  const open = useCallback(
    (file: HubFile) =>
      run(async () => {
        setOpened((previous) => {
          if (previous?.url) URL.revokeObjectURL(previous.url);
          return { file, url: null };
        });
        writeLocation({ path, file: file.id });
        if (previewKind(file.mediaType) !== null) {
          const url = URL.createObjectURL(await downloadFile(token, file.id));
          setOpened({ file, url });
        }
      }),
    [run, token, path],
  );

  // A link to one file (`?file=<id>`), for example from Claude.
  useEffect(() => {
    const id = initial.current.file;
    if (id === null) return;
    void run(async () => {
      const file = await getFile(token, id);
      if (file === null) {
        setError('That file does not exist (any more).');
        return;
      }
      // Shown in its directory.
      const where = directoryOf(file.path);
      setPath(where);
      setUploadFolder(where);
      void open(file);
    });
    // Once, at start.
  }, []);

  // "Upload here" links (`?upload=1`) open the file chooser's form at once.
  useEffect(() => {
    if (initial.current.upload) document.getElementById('upload')?.scrollIntoView();
  }, []);

  const closeOpened = () => {
    if (opened?.url) URL.revokeObjectURL(opened.url);
    setOpened(null);
    writeLocation({ path, file: null });
  };

  /** Shows a directory (null: the list of folders). */
  const go = (next: string | null) => {
    setPath(next);
    setUploadFolder(next ?? '');
    setOpened(null);
    setNewFolder(null);
    setError(null);
    writeLocation({ path: next, file: null });
  };

  const loadMore = () =>
    run(async () => {
      if (path === null || directory === null) return;
      const next = await getDirectory(token, path, directory.files.pageInfo.endCursor);
      if (next !== null) setDirectory({ ...next, files: { ...next.files, nodes: [...directory.files.nodes, ...next.files.nodes] } });
    });

  /** Makes a folder (at the top) or a directory below the one shown; empty, in Drive too. */
  const onCreateFolder = async (event: FormEvent) => {
    event.preventDefault();
    const target = childPath(path, newFolder ?? '');
    if (target === '') return;
    const result = await run(() => createDirectory(token, target));
    if (succeeded(result)) {
      setNewFolder(null);
      setNotice(`Made the folder ${target}.`);
      await reload();
    }
  };

  const onUpload = async (event: FormEvent) => {
    event.preventDefault();
    const target = uploadFolder.trim().replace(/^\/+|\/+$/g, '');
    if (target === '' || chosen.length === 0) return;
    const done = await run(async () => {
      for (const [index, file] of chosen.entries()) {
        await uploadFile(token, `${target}/${file.name}`, file, (fraction) =>
          setProgress(`Uploading ${file.name} (${index + 1} of ${chosen.length}): ${Math.round(fraction * 100)}%`),
        );
      }
      return true;
    });
    setProgress(null);
    if (done) {
      setNotice(`Uploaded ${chosen.length === 1 ? chosen[0].name : `${chosen.length} files`} to ${target}.`);
      setChosen([]);
      if (fileInput.current) fileInput.current.value = '';
      // Show where they went.
      if (target !== path) go(target);
      else await reload();
    }
  };

  const onDownload = (file: HubFile) => run(async () => save(await downloadFile(token, file.id), file.name));

  /** Runs a mutation; on success reloads the lists. */
  const mutate = async (action: () => ReturnType<typeof deleteFile>) => {
    const ok = succeeded(await run(action));
    if (ok) await reload();
    return ok;
  };

  const onDelete = async (file: HubFile) => {
    setConfirmingDelete(null);
    if (opened?.file.id === file.id) closeOpened();
    await mutate(() => deleteFile(token, file.id));
  };

  /** Moves or renames a file to the path typed; the list then shows where it went. */
  const onMove = async (event: FormEvent, file: HubFile) => {
    event.preventDefault();
    const to = cleanPath(moving?.to ?? '');
    if (to === '' || to === file.path) return setMoving(null);
    const result = await run(() => moveFile(token, file.id, to));
    if (succeeded(result)) {
      setMoving(null);
      if (opened?.file.id === file.id) closeOpened();
      setNotice(`Moved ${file.name} to ${to}.`);
      await reload();
    }
  };

  /** Makes a public link to the file (shares service); the link shows with a copy button. */
  const onShare = async (file: HubFile, days: number | null) => {
    const result = await run(() => createShare(token, file.id, days));
    if (succeeded(result) && result?.share) setSharing({ fileId: file.id, url: result.share.url });
  };

  const copyLink = (url: string) =>
    run(async () => {
      await navigator.clipboard.writeText(url);
      setNotice('Link copied.');
    });

  /** "Share" and, once open, the expiry choices or the new link. */
  const shareControls = (file: HubFile) =>
    sharing?.fileId !== file.id ? (
      <button disabled={busy} onClick={() => setSharing({ fileId: file.id, url: null })}>Share</button>
    ) : sharing.url === null ? (
      <span className="share-choices" role="group" aria-label={`Share ${file.name} for`}>
        <span className="muted">Public link for</span>
        {EXPIRY_CHOICES.map((choice) => (
          <button key={choice.label} disabled={busy} onClick={() => void onShare(file, choice.days)}>{choice.label}</button>
        ))}
        <button onClick={() => setSharing(null)}>Cancel</button>
      </span>
    ) : (
      <span className="share-choices">
        <input readOnly value={sharing.url} aria-label={`Public link to ${file.name}`} onFocus={(e) => e.target.select()} />
        <button disabled={busy} onClick={() => void copyLink(sharing.url ?? '')}>Copy link</button>
        <button onClick={() => setSharing(null)}>Done</button>
      </span>
    );

  // The files service scans the hub's Drive folder every hour for what was changed there by hand
  // (files added, moved, trashed or moved out); this runs the scan now.
  const onScanDrive = async () => {
    const result = await run(() => scanDrive(token));
    if (result === undefined) return;
    if (result.userErrors.length > 0) setError(result.userErrors.map((e) => e.message).join(' '));
    await reload();
  };

  const onDisconnect = async () => {
    setConfirmingDisconnect(false);
    if (succeeded(await run(() => disconnectGoogleDrive(token)))) await reload();
  };

  return (
    <main className="content">
      <h1>Files</h1>

      {drive !== null && (
        <section className="card" aria-label="Storage">
          {drive.storage === 'google-drive' ? (
            drive.connected ? (
              <div className="message">
                <span>
                  Google Drive connected{drive.account !== null && <> as <strong>{drive.account}</strong></>}
                  {drive.lastScanAt !== null && (
                    <span className="muted">
                      {' '}· checked for changes made in Drive {new Date(drive.lastScanAt).toLocaleString()}
                      {drive.lastScan !== null && scanSummary(drive.lastScan)}
                    </span>
                  )}
                </span>
                <button disabled={busy} onClick={() => void onScanDrive()}>Check Drive now</button>
                {confirmingDisconnect ? (
                  <>
                    <button className="danger" disabled={busy} onClick={() => void onDisconnect()}>Really disconnect</button>
                    <button onClick={() => setConfirmingDisconnect(false)}>Keep</button>
                  </>
                ) : (
                  <button disabled={busy} onClick={() => setConfirmingDisconnect(true)}>Disconnect</button>
                )}
              </div>
            ) : (
              <div className="message">
                <span>Google Drive is not connected: files cannot be stored yet.</span>
                {driveClientId === '' ? (
                  <span className="error">GOOGLE_DRIVE_CLIENT_ID is not set for the admin app.</span>
                ) : (
                  <button className="primary" disabled={busy} onClick={() => void startDriveConnect(driveClientId)}>
                    Connect Google Drive
                  </button>
                )}
              </div>
            )
          ) : (
            <span className="muted">Files are kept on this machine's disk (the local stand-in for Google Drive).</span>
          )}
          {drive.lastError !== null && <p className="error">Last error from Google: {drive.lastError}</p>}
        </section>
      )}

      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {error !== null && <p className="error" role="alert">{error}</p>}

      <nav className="breadcrumbs" aria-label="Where">
        {path === null ? (
          <strong>All folders</strong>
        ) : (
          <button className="link" onClick={() => go(null)}>All folders</button>
        )}
        {breadcrumbs(path ?? '').map((crumb, index, all) => (
          <span key={crumb.path}>
            {' / '}
            {index === all.length - 1 ? <strong>{crumb.name}</strong> : <button className="link" onClick={() => go(crumb.path)}>{crumb.name}</button>}
          </span>
        ))}
      </nav>

      <div className="actions">
        {newFolder === null ? (
          <button disabled={busy} onClick={() => setNewFolder('')}>New folder</button>
        ) : (
          <form className="new-folder" onSubmit={(e) => void onCreateFolder(e)}>
            <input
              autoFocus
              value={newFolder}
              onChange={(e) => setNewFolder(e.target.value)}
              placeholder={path === null ? 'Folder, e.g. documents' : 'Name, e.g. 2026'}
              aria-label="New folder name"
            />
            <button className="primary" disabled={busy || cleanPath(newFolder) === ''}>Make folder</button>
            <button type="button" onClick={() => setNewFolder(null)}>Cancel</button>
          </form>
        )}
      </div>

      {opened !== null && (
        <section className="card opened" aria-label="Opened file">
          <div className="message">
            <strong>{opened.file.name}</strong>
            <span className="muted">{opened.file.path} · {formatSize(opened.file.size)}</span>
          </div>
          {opened.url !== null && previewKind(opened.file.mediaType) === 'video' && <video src={opened.url} controls />}
          {opened.url !== null && previewKind(opened.file.mediaType) === 'image' && <img src={opened.url} alt={opened.file.name} />}
          {opened.url !== null && previewKind(opened.file.mediaType) === 'audio' && <audio src={opened.url} controls />}
          {previewKind(opened.file.mediaType) === null && <p className="muted">This kind of file cannot be shown here; download it.</p>}
          <div className="actions">
            <button disabled={busy} onClick={() => void onDownload(opened.file)}>Download</button>
            {shareControls(opened.file)}
            <button onClick={closeOpened}>Close</button>
          </div>
        </section>
      )}

      {path === null ? (
        folders === null ? (
          <p className="muted">Loading…</p>
        ) : folders.length === 0 ? (
          <p className="muted">No folders yet: make one, or upload into a new one.</p>
        ) : (
          <ul className="list" aria-label="Folders">
            {folders.map((f) => (
              <li key={f.name}>
                <div className="message">
                  <button className="link folder" onClick={() => go(f.name)}>{f.name}/</button>
                  <span className="muted">
                    {f.fileCount === 0 ? 'empty' : `${f.fileCount} ${f.fileCount === 1 ? 'file' : 'files'} · ${formatSize(f.size)}`}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : directory === null ? (
        <p className="muted">{busy ? 'Loading…' : ''}</p>
      ) : directory.missing === true ? (
        <p className="muted">Nothing in {directory.path} yet: upload into it, or make it with New folder.</p>
      ) : directory.directories.length === 0 && directory.files.nodes.length === 0 ? (
        <p className="muted">This folder is empty.</p>
      ) : (
        <ul className="list" aria-label={`In ${directory.path}`}>
          {directory.directories.map((d) => (
            <li key={d.path}>
              <div className="message">
                <button className="link folder" onClick={() => go(d.path)}>{d.name}/</button>
              </div>
            </li>
          ))}
          {directory.files.nodes.map((file) => (
            <li key={file.id}>
              <div className="message">
                <span>{file.name}</span>
                <span className="muted">
                  {formatSize(file.size)} · {new Date(file.updatedAt).toLocaleString()}
                </span>
              </div>
              <div className="actions">
                <button disabled={busy} onClick={() => void open(file)}>Open</button>
                <button disabled={busy} onClick={() => void onDownload(file)}>Download</button>
                {moving?.fileId === file.id ? (
                  <form className="move" onSubmit={(e) => void onMove(e, file)}>
                    <input
                      autoFocus
                      value={moving.to}
                      onChange={(e) => setMoving({ fileId: file.id, to: e.target.value })}
                      aria-label={`New path for ${file.name}`}
                    />
                    <button className="primary" disabled={busy || cleanPath(moving.to) === ''}>Move here</button>
                    <button type="button" onClick={() => setMoving(null)}>Cancel</button>
                  </form>
                ) : (
                  <button disabled={busy} onClick={() => setMoving({ fileId: file.id, to: file.path })}>Move</button>
                )}
                {shareControls(file)}
                {confirmingDelete === file.id ? (
                  <>
                    <button className="danger" disabled={busy} onClick={() => void onDelete(file)}>Really delete</button>
                    <button onClick={() => setConfirmingDelete(null)}>Keep</button>
                  </>
                ) : (
                  <button disabled={busy} onClick={() => setConfirmingDelete(file.id)}>Delete</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {directory !== null && directory.files.totalCount > 0 && (
        <footer className="muted">
          {directory.files.nodes.length} of {directory.files.totalCount} files
          {directory.files.pageInfo.hasNextPage && (
            <button disabled={busy} onClick={() => void loadMore()}>Load more</button>
          )}
        </footer>
      )}

      <h2 id="upload">Upload{path !== null && <> to {path}</>}</h2>
      <form className="upload" onSubmit={(e) => void onUpload(e)}>
        <input value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} placeholder="Folder, e.g. documents/2026" aria-label="Upload to folder" />
        <input ref={fileInput} type="file" multiple aria-label="Files to upload" onChange={(e) => setChosen(Array.from(e.target.files ?? []))} />
        <button className="primary" disabled={busy || chosen.length === 0 || uploadFolder.trim() === ''}>Upload</button>
      </form>
      {progress !== null && <p className="muted" role="status">{progress}</p>}

      {deleted.length > 0 && (
        <>
          <h2>Recently deleted</h2>
          <p className="muted">Restorable for {RETENTION_DAYS} days, then removed for good.</p>
          <ul className="list">
            {deleted.map((file) => (
              <li key={file.id}>
                <div className="message">
                  <span>{file.name}</span>
                  <span className="muted">{file.path} · deleted {new Date(file.deletedAt ?? '').toLocaleString()}</span>
                </div>
                <div className="actions">
                  {file.restorable ? (
                    <button disabled={busy} onClick={() => void mutate(() => restoreFile(token, file.id))}>Restore</button>
                  ) : (
                    <span className="muted">Moved out of the hub's Drive folder or deleted in Drive</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

/** What the last check of Drive changed, in a few words; nothing when it changed nothing. */
function scanSummary(scan: DriveScan): string {
  const parts = [
    [scan.added, 'added'],
    [scan.moved, 'moved'],
    [scan.removed, 'deleted'],
    [scan.restored, 'restored'],
  ]
    .filter(([count]) => count !== 0)
    .map(([count, what]) => `${count} ${what}`);
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
}
