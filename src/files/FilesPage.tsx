import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { createShare, EXPIRY_CHOICES } from '../shares/api.ts';
import { count, size, when } from '../ui/format.ts';
import { ErrorNote, PageHead, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  breadcrumbs,
  childPath,
  createDirectory,
  deleteFile,
  directoryOf,
  downloadFile,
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
  type FilePage,
  type Folder,
  type HubFile,
} from './api.ts';

/**
 * Files: the folders, a directory to browse (`?path=`), uploads into it (`&upload` opens the upload
 * at once, from Quick add), a file to open, download, move, share or delete, the bin, and where the
 * files are kept (Google Drive).
 */
export function FilesPage({ token, search, navigate, onSessionExpired }: PageProps) {
  const path = search.get('path');
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [folders, setFolders] = useState<Folder[] | null>(null);
  const [directory, setDirectory] = useState<Directory | null | undefined>(undefined);
  const [drive, setDrive] = useState<DriveStatus | null>(null);
  const [opened, setOpened] = useState<HubFile | null>(null);
  const [binOpen, setBinOpen] = useState(false);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [uploading, setUploading] = useState<{ name: string; fraction: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const go = (to: string | null) => navigate(to === null ? '/browse' : `/browse?path=${encodeURIComponent(to)}`);

  const reload = useCallback(
    () =>
      run(async () => {
        if (path === null) {
          const [all, status] = await Promise.all([listFolders(token), getDrive(token)]);
          setFolders(all);
          setDrive(status);
        } else {
          setDirectory(await getDirectory(token, path, null));
        }
      }),
    [run, token, path],
  );
  useEffect(() => {
    setDirectory(undefined);
    void reload();
  }, [reload]);

  // A link to one file (?file=<id>, as notifications and search give) opens it straight away.
  const fileId = search.get('file');
  useEffect(() => {
    if (fileId === null) return;
    void run(async () => {
      const file = await getFile(token, fileId);
      if (file === null) setError('That file is no longer in the hub.');
      else setOpened(file);
    });
  }, [run, token, fileId, setError]);

  const loadMore = () =>
    run(async () => {
      if (directory == null || path === null) return;
      const next = await getDirectory(token, path, directory.files.pageInfo.endCursor);
      if (next !== null) setDirectory({ ...next, files: { ...next.files, nodes: [...directory.files.nodes, ...next.files.nodes] } });
    });

  const upload = async (files: FileList | null) => {
    if (files === null || path === null) return;
    for (const file of Array.from(files)) {
      setUploading({ name: file.name, fraction: 0 });
      const done = await run(() => uploadFile(token, `${path}/${file.name}`, file, (fraction) => setUploading({ name: file.name, fraction })));
      if (done === undefined) break;
    }
    setUploading(null);
    setNotice(`Uploaded to ${path}/.`);
    await reload();
  };

  const makeFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (newFolder === null || newFolder.trim() === '') return;
    const target = childPath(path, newFolder);
    if (succeeded(await run(() => createDirectory(token, target)))) {
      setNewFolder(null);
      go(target);
    }
  };

  const back = path === null ? null : directoryOf(path) === path ? null : directoryOf(path);
  return (
    <>
      {path !== null && (
        <nav className="crumbs" aria-label="Folders">
          <a
            href="/browse"
            onClick={(e) => {
              e.preventDefault();
              go(null);
            }}
          >
            All folders
          </a>
          {breadcrumbs(path).map((c) => (
            <span key={c.path}>
              {' / '}
              <a
                href={`/browse?path=${encodeURIComponent(c.path)}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(c.path);
                }}
              >
                {c.name}
              </a>
            </span>
          ))}
        </nav>
      )}
      <PageHead title={path === null ? 'Files' : (breadcrumbs(path).at(-1)?.name ?? path)}>
        {path !== null && (
          <>
            <button className="btn primary" onClick={() => picker.current?.click()} disabled={uploading !== null}>
              Upload
            </button>
            <button className="btn" onClick={() => setNewFolder('')}>
              New folder
            </button>
          </>
        )}
        {path === null && (
          <button className="btn" onClick={() => setBinOpen(true)}>
            Bin
          </button>
        )}
      </PageHead>
      <input ref={picker} type="file" multiple hidden aria-label="Files to upload" onChange={(e) => void upload(e.target.files)} />
      {notice !== null && <p className="ok" role="status">{notice}</p>}
      <ErrorNote message={error} />
      {uploading !== null && (
        <p className="muted" role="status">
          Uploading {uploading.name}: {Math.round(uploading.fraction * 100)}%
        </p>
      )}
      {path !== null && search.has('upload') && uploading === null && (
        <button className="drop" onClick={() => picker.current?.click()}>
          Choose files to upload into {path}/
        </button>
      )}

      {path === null && folders !== null && (
        <>
          <div className="card list">
            {folders.length === 0 && <p className="muted empty">No folders yet.</p>}
            {folders.map((f) => (
              <a
                key={f.name}
                className="r link"
                href={`/browse?path=${encodeURIComponent(f.name)}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(f.name);
                }}
              >
                <div className="t">
                  <b>{f.name}/</b>
                  <span>{count(f.fileCount)} files</span>
                </div>
                <div className="end">{size(f.size)}</div>
              </a>
            ))}
          </div>
          {drive !== null && <DriveCard drive={drive} busy={busy} onScan={() => void run(() => scanDrive(token)).then((r) => r !== undefined && setNotice(`Drive checked: ${r.added} added, ${r.moved} moved, ${r.removed} removed, ${r.restored} restored.`))} />}
        </>
      )}

      {path !== null && directory === null && <p className="muted">This folder does not exist.</p>}
      {path !== null && directory != null && (
        <div className="card list">
          {back !== null && (
            <button className="r link" onClick={() => go(back)}>
              <div className="t">
                <b>‹ ..</b>
              </div>
            </button>
          )}
          {directory.directories.map((d) => (
            <button key={d.path} className="r link" onClick={() => go(d.path)}>
              <div className="t">
                <b>{d.name}/</b>
              </div>
            </button>
          ))}
          {directory.files.nodes.map((f) => (
            <button key={f.id} className="r link" onClick={() => setOpened(f)}>
              <div className="t">
                <b>{f.name}</b>
                <span>{f.mediaType}</span>
              </div>
              <div className="end">
                {size(f.size)} · {when(f.updatedAt)}
              </div>
            </button>
          ))}
          {directory.directories.length === 0 && directory.files.nodes.length === 0 && <p className="muted empty">Empty.</p>}
          {directory.files.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}

      {newFolder !== null && (
        <Sheet title="New folder" onClose={() => setNewFolder(null)}>
          <form className="form" onSubmit={(e) => void makeFolder(e)}>
            <label>
              Name (in {path}/)
              <input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} autoFocus required />
            </label>
            <button className="btn primary" disabled={busy}>
              Make folder
            </button>
          </form>
        </Sheet>
      )}
      {opened !== null && (
        <FileSheet
          file={opened}
          token={token}
          onClose={() => {
            setOpened(null);
            if (fileId !== null) go(path);
          }}
          onChanged={(message) => {
            setOpened(null);
            if (fileId !== null) go(path);
            setNotice(message);
            void reload();
          }}
          onError={setError}
          onSessionExpired={onSessionExpired}
        />
      )}
      {binOpen && <BinSheet token={token} onClose={() => setBinOpen(false)} onSessionExpired={onSessionExpired} />}
    </>
  );
}

function DriveCard({ drive, busy, onScan }: { drive: DriveStatus; busy: boolean; onScan: () => void }) {
  return (
    <div className="card status-line">
      <span>
        <b>{drive.storage === 'google-drive' ? 'Google Drive' : 'Local disk'}</b>{' '}
        {drive.lastError !== null ? (
          <span className="bad">{drive.lastError}</span>
        ) : (
          <span className="muted">
            {drive.account ?? (drive.connected ? 'connected' : 'not connected')}
            {drive.lastScanAt !== null && ` · checked ${when(drive.lastScanAt)}`}
          </span>
        )}
      </span>
      {drive.storage === 'google-drive' && (
        <button className="btn small" disabled={busy} onClick={onScan}>
          Check Drive now
        </button>
      )}
    </div>
  );
}

/** A file: see it (an image, a video, a sound), download, move, share, delete. */
function FileSheet({
  file,
  token,
  onClose,
  onChanged,
  onError,
  onSessionExpired,
}: {
  file: HubFile;
  token: string;
  onClose: () => void;
  onChanged: (message: string) => void;
  onError: (message: string) => void;
  onSessionExpired: () => void;
}) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [preview, setPreview] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const kind = previewKind(file.mediaType);

  useEffect(() => () => void (preview !== null && URL.revokeObjectURL(preview)), [preview]);

  const blob = () => run(() => downloadFile(token, file.id));
  const show = async () => {
    const b = await blob();
    if (b !== undefined) setPreview(URL.createObjectURL(b));
  };
  const download = async () => {
    const b = await blob();
    if (b === undefined) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  const share = async (days: number | null) => {
    const result = await run(() => createShare(token, file.id, days));
    if (succeeded(result) && result?.share) setLink(result.share.url);
  };

  return (
    <Sheet title={file.name} onClose={onClose}>
      <ErrorNote message={error} />
      <p className="muted">
        {file.path} · {size(file.size)} · {file.mediaType} · changed {when(file.updatedAt)}
      </p>
      {preview !== null && kind === 'image' && <img className="preview" src={preview} alt={file.name} />}
      {preview !== null && kind === 'video' && <video className="preview" src={preview} controls />}
      {preview !== null && kind === 'audio' && <audio src={preview} controls />}
      <div className="opts">
        {kind !== null && preview === null && (
          <button className="btn" disabled={busy} onClick={() => void show()}>
            Open
          </button>
        )}
        <button className="btn" disabled={busy} onClick={() => void download()}>
          Download
        </button>
        <button className="btn" onClick={() => setMoving(file.path)}>
          Move or rename
        </button>
        <button className="btn danger" onClick={() => setConfirmDelete(true)}>
          Delete
        </button>
      </div>
      <h3>Public link</h3>
      {link === null ? (
        <div className="opts">
          {EXPIRY_CHOICES.map((c) => (
            <button key={c.label} className="btn" disabled={busy} onClick={() => void share(c.days)}>
              {c.days === null ? 'A link that never ends' : `A link for ${c.label}`}
            </button>
          ))}
        </div>
      ) : (
        <div className="opts">
          <input readOnly value={link} aria-label="The public link" onFocus={(e) => e.target.select()} />
          <button className="btn" onClick={() => void navigator.clipboard.writeText(link).catch(() => onError('Could not copy: select the link and copy it.'))}>
            Copy link
          </button>
        </div>
      )}
      {moving !== null && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => moveFile(token, file.id, moving.trim())).then((r) => succeeded(r) && onChanged(`Moved to ${moving.trim()}.`));
          }}
        >
          <label>
            New path
            <input value={moving} onChange={(e) => setMoving(e.target.value)} autoFocus />
          </label>
          <button className="btn primary" disabled={busy}>
            Move here
          </button>
        </form>
      )}
      {confirmDelete && (
        <div className="confirm" role="alert">
          Delete {file.name}? It stays in the bin for 30 days.
          <button className="btn danger" disabled={busy} onClick={() => void run(() => deleteFile(token, file.id)).then((r) => succeeded(r) && onChanged(`${file.name} is in the bin.`))}>
            Really delete
          </button>
          <button className="btn" onClick={() => setConfirmDelete(false)}>
            Keep
          </button>
        </div>
      )}
    </Sheet>
  );
}

/** The bin: deleted files, restorable for 30 days. */
function BinSheet({ token, onClose, onSessionExpired }: { token: string; onClose: () => void; onSessionExpired: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [page, setPage] = useState<FilePage | null>(null);
  const reload = useCallback(() => run(async () => setPage(await listDeletedFiles(token))), [run, token]);
  useEffect(() => void reload(), [reload]);
  return (
    <Sheet title="Bin" onClose={onClose}>
      <p className="muted">Deleted files stay here for 30 days.</p>
      <ErrorNote message={error} />
      {page !== null && page.nodes.length === 0 && <p className="muted">The bin is empty.</p>}
      {page?.nodes.map((f) => (
        <div key={f.id} className="r">
          <div className="t">
            <b>{f.name}</b>
            <span>
              {f.path} · deleted {f.deletedAt === null ? '' : when(f.deletedAt)}
            </span>
          </div>
          {f.restorable ? (
            <button className="btn small" disabled={busy} onClick={() => void run(() => restoreFile(token, f.id)).then((r) => succeeded(r) && void reload())}>
              Restore
            </button>
          ) : (
            <span className="muted">gone from Drive</span>
          )}
        </div>
      ))}
    </Sheet>
  );
}
