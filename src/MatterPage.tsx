import { useCallback, useEffect, useState } from 'react';
import { downloadFile } from './files.ts';
import { Icon, type IconName } from './MattersIcons.tsx';
import { CloseSheet, FileSheet, LinkMatterSheet, LinkSheet, NoteSheet, SnoozeSheet, TagsSheet } from './MatterSheets.tsx';
import { deleteMatter, getMatter, removeItem, reopenMatter, restoreMatter, type LinkKind, type Matter, type MatterItem } from './matters.ts';
import { countdown, moment, shortDay, shortUrl, today, when, years } from './matters-format.ts';
import { useApi } from './useApi.ts';
import type { UserError } from './api.ts';

type Props = { token: string; id: string; onSessionExpired: () => void; go: (path: string) => void };
type SheetName = 'note' | 'link' | 'file' | 'link-matter' | 'tags' | 'close' | 'snooze' | null;

const LINK_LABEL: Record<LinkKind, string> = {
  BLOCKS: 'Blocks', BLOCKED_BY: 'Blocked by', BEFORE: 'Before', AFTER: 'After', PART_OF: 'Part of', CONTAINS: 'Contains', RELATED: 'Related',
};

/**
 * A matter's page: its time, its tags, its links, the actions, its timeline (the matter's own items)
 * and, for a recurring matter, its occurrences with their items.
 */
export function MatterPage({ token, id, onSessionExpired, go }: Props) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [matter, setMatter] = useState<Matter | null | undefined>(undefined);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const reload = useCallback(() => run(async () => setMatter(await getMatter(token, id))), [run, token, id]);
  useEffect(() => void reload(), [reload]);

  /** Runs a change; when it is accepted, reloads the page (or does what `after` says). */
  const change = async (action: () => Promise<{ userErrors: UserError[] }>, after: () => void = () => void reload()) => {
    if (succeeded(await run(action))) after();
  };
  const remove = (item: MatterItem) => void change(() => removeItem(token, item.id));

  const done = () => {
    setSheet(null);
    void reload();
  };
  const sheetProps = { token, run, succeeded, busy, onClose: () => setSheet(null) };

  if (matter === undefined) return <main className="matters"><p className="m-ok">Loading…</p></main>;
  if (matter === null) return <main className="matters"><div className="m-page"><p className="m-error">No such matter.</p><button className="m-act" onClick={() => go('/matters')}>Back to Now</button></div></main>;

  const recurring = matter.time.recurrence !== null;
  // The matter's own items; a recurring matter's occurrence items are shown with their occurrence.
  const items: MatterItem[] = matter.items;
  const ownItems = recurring ? items.filter((item) => item.occurrence === null) : items;
  const open = matter.status === 'OPEN' || matter.status === 'PAST';
  const deadline = matter.time.kind === 'DEADLINE' && matter.time.date !== null ? countdown(matter.time.date, today()) : null;
  const waiting = new Set(matter.waitsFor.map((m) => m.id));

  return (
    <main className="matters">
      <div className="m-page">
        <header className="m-mtop">
          <button className="m-back" onClick={() => (history.length > 1 ? history.back() : go('/matters'))}><Icon name="back" /> Back</button>
          <h1>{matter.title}</h1>
          <div className="m-when">
            <span className={`m-pill${deadline !== null && deadline.heat === 'hot' && matter.status === 'OPEN' ? ' m-hot' : ''}`}>
              <Icon name={matter.time.kind === 'DEADLINE' ? 'flag' : matter.time.kind === 'AT' ? 'calendar' : 'folder'} />
              {when(matter.time)}
              {deadline !== null && matter.status === 'OPEN' ? ` · ${deadline.text}` : ''}
            </span>
            {recurring && <span className="m-pill"><Icon name="repeat" />{matter.time.recurrence?.text}</span>}
            {matter.status === 'CLOSED' && <span className="m-pill"><Icon name="check" />Closed</span>}
            {matter.status === 'PAST' && <span className="m-pill"><Icon name="check" />Over</span>}
            {matter.status === 'DELETED' && <span className="m-pill"><Icon name="trash" />Deleted</span>}
            {matter.snoozedUntil !== null && <span className="m-pill"><Icon name="bell" />quiet until {shortDay(matter.snoozedUntil)}</span>}
          </div>
          {matter.tags.length > 0 && (
            <div className="m-tags" aria-label="Tags">
              {matter.tags.map((tag) => (
                <a key={tag} className="m-chip" href={tagSearch(tag)} onClick={(e) => { e.preventDefault(); go(tagSearch(tag)); }}>
                  <Icon name="tag" />{tag}
                </a>
              ))}
            </div>
          )}
        </header>

        {error !== null && <p className="m-error" role="alert">{error}</p>}

        {matter.outcome !== null && (
          <div className="m-outcome">
            <small>Outcome</small>
            <p>{matter.outcome}</p>
          </div>
        )}

        {matter.links.length > 0 && (
          <div className="m-links">
            {matter.links.map((link) => (
              <button key={`${link.kind}-${link.matter.id}`} className={`m-lnk${link.kind === 'BLOCKED_BY' && waiting.has(link.matter.id) ? ' m-wait' : ''}`} onClick={() => go(`/matters/${link.matter.id}`)}>
                <span className="m-k">{LINK_LABEL[link.kind]}</span>
                <b>{link.matter.title}</b>
                <span className="m-st">{link.matter.status === 'CLOSED' ? 'closed' : link.matter.time.kind === 'NONE' ? '' : when(link.matter.time)}</span>
              </button>
            ))}
          </div>
        )}

        <div className="m-acts">
          {matter.status !== 'DELETED' && (
            <>
              <button className="m-act" onClick={() => setSheet('note')}><Icon name="note" />Note</button>
              <button className="m-act" onClick={() => setSheet('link')}><Icon name="link" />Link</button>
              <button className="m-act" onClick={() => setSheet('file')}><Icon name="file" />File</button>
              <button className="m-act" onClick={() => setSheet('link-matter')}><Icon name="link" />Link a matter</button>
              <button className="m-act" onClick={() => setSheet('tags')}><Icon name="tag" />Tags</button>
              {matter.time.kind !== 'NONE' && open && <button className="m-act" onClick={() => setSheet('snooze')}><Icon name="bell" />Quiet</button>}
              {!recurring && open && <button className="m-act m-main" onClick={() => setSheet('close')}><Icon name="check" />Close…</button>}
              {matter.status === 'CLOSED' && <button className="m-act" disabled={busy} onClick={() => void change(() => reopenMatter(token, matter.id))}>Reopen</button>}
              {confirmDelete ? (
                <>
                  <button className="m-act m-danger" disabled={busy} onClick={() => void change(() => deleteMatter(token, matter.id), () => go('/matters'))}>Really delete</button>
                  <button className="m-act" onClick={() => setConfirmDelete(false)}>Keep</button>
                </>
              ) : (
                <button className="m-act" onClick={() => setConfirmDelete(true)}><Icon name="trash" />Delete</button>
              )}
            </>
          )}
          {matter.status === 'DELETED' && <button className="m-act m-main" disabled={busy} onClick={() => void change(() => restoreMatter(token, matter.id))}>Restore</button>}
        </div>

        <section className="m-tl">
          <h2>Timeline</h2>
          {ownItems.length === 0 ? <p className="m-empty">Nothing yet: add notes, links, files and screenshots as they come.</p> : <Timeline items={ownItems} token={token} onRemove={remove} run={run} />}
        </section>

        {recurring && (
          <section className="m-occ">
            <h2>Occurrences</h2>
            {matter.occurrences.map((occurrence) => {
              const next = occurrence.date === matter.nextOccurrence;
              return (
                <details key={occurrence.date} className={`m-oc${next ? ' m-next' : ''}`} open={next || occurrence.items.length > 0}>
                  <summary>
                    <b>{shortDay(occurrence.date)}{next ? ' · next' : ''}</b>
                    <span>
                      {occurrence.years !== null ? years(occurrence.years, matter.time.countStyle) + ' · ' : ''}
                      {occurrence.items.length} {occurrence.items.length === 1 ? 'item' : 'items'}
                    </span>
                  </summary>
                  <div className="m-in">
                    {occurrence.items.length === 0 ? <p className="m-empty">Nothing kept for this day.</p> : <Timeline items={occurrence.items} token={token} onRemove={remove} run={run} />}
                  </div>
                </details>
              );
            })}
          </section>
        )}
      </div>

      {sheet === 'note' && <NoteSheet {...sheetProps} matterId={matter.id} onAdded={done} />}
      {sheet === 'link' && <LinkSheet {...sheetProps} matterId={matter.id} onAdded={done} />}
      {sheet === 'file' && <FileSheet {...sheetProps} matterId={matter.id} onAdded={done} />}
      {sheet === 'link-matter' && <LinkMatterSheet {...sheetProps} matter={matter} onLinked={done} />}
      {sheet === 'tags' && <TagsSheet {...sheetProps} matter={matter} onSaved={done} />}
      {sheet === 'close' && <CloseSheet {...sheetProps} matter={matter} onClosed={done} />}
      {sheet === 'snooze' && <SnoozeSheet {...sheetProps} matter={matter} onSnoozed={done} />}
    </main>
  );
}

/** Search's address for the matters with a tag. */
export const tagSearch = (tag: string): string => `/matters/search?tag=${encodeURIComponent(tag)}`;

const ITEM_ICON = (item: MatterItem): IconName => (item.kind === 'NOTE' ? 'note' : item.kind === 'LINK' ? 'link' : item.mediaType?.startsWith('image/') ? 'image' : 'file');

/** Items newest first: notes, link cards, files (pictures shown), each removable. */
function Timeline({ items, token, onRemove, run }: { items: MatterItem[]; token: string; onRemove: (item: MatterItem) => void; run: <T>(action: () => Promise<T>) => Promise<T | undefined> }) {
  return (
    <div>
      {items.map((item) => (
        <div key={item.id} className="m-item">
          <span className="m-ic"><Icon name={ITEM_ICON(item)} /></span>
          <div>
            <div className="m-ts">
              <span>{moment(item.createdAt)}</span>
              <button onClick={() => onRemove(item)} aria-label="Remove from the timeline">Remove</button>
            </div>
            {item.kind === 'NOTE' && <p>{item.text}</p>}
            {item.kind === 'LINK' && item.url !== null && (
              <a className="m-card" href={item.url} target="_blank" rel="noopener noreferrer">
                <b>{item.title ?? shortUrl(item.url)}</b>
                <span>{shortUrl(item.url)}</span>
              </a>
            )}
            {item.kind === 'FILE' && item.fileId !== null && <FileItem item={item} token={token} run={run} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** A file: a picture is shown (loaded through the file route); any file opens on a tap. */
function FileItem({ item, token, run }: { item: MatterItem; token: string; run: <T>(action: () => Promise<T>) => Promise<T | undefined> }) {
  const [url, setUrl] = useState<string | null>(null);
  const image = item.mediaType?.startsWith('image/') === true;
  useEffect(() => {
    if (!image || item.fileId === null) return;
    let objectUrl: string | null = null;
    void downloadFile(token, item.fileId).then((blob) => setUrl((objectUrl = URL.createObjectURL(blob)))).catch(() => undefined);
    return () => {
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    };
  }, [image, item.fileId, token]);
  const open = () =>
    void run(async () => {
      if (item.fileId === null) return;
      const blob = await downloadFile(token, item.fileId);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = item.name ?? 'file';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    });
  return image ? (
    <button className="m-shot" onClick={open} aria-label={`Open ${item.name ?? 'the picture'}`}>
      {url !== null ? <img src={url} alt={item.name ?? ''} /> : <span className="m-note">{item.name}</span>}
    </button>
  ) : (
    <button className="m-card" onClick={open}>
      <b>{item.name}</b>
      <span>{item.mediaType ?? 'file'}{item.size !== null ? ` · ${Math.max(1, Math.round(item.size / 1024))} KB` : ''} · in Drive</span>
    </button>
  );
}
