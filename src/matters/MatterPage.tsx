import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { downloadFile } from '../files/api.ts';
import { CloseSheet, FileSheet, LinkMatterSheet, LinkSheet, NoteSheet, SnoozeSheet, TagsSheet } from './MatterSheets.tsx';
import { deleteMatter, getMatter, removeItem, reopenMatter, restoreMatter, type LinkKind, type Matter, type MatterItem } from './api.ts';
import { countdown, moment, shortDay, shortUrl, today, when, years } from './format.ts';
import { Back, ErrorNote, Facts, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import type { UserError } from '../api.ts';

type Props = { token: string; id: string; onSessionExpired: () => void; go: (path: string) => void };
type SheetName = 'note' | 'link' | 'file' | 'link-matter' | 'tags' | 'close' | 'snooze' | null;
type Run = <T>(action: () => Promise<T>) => Promise<T | undefined>;

const LINK_LABEL: Record<LinkKind, string> = {
  BLOCKS: 'Blocks',
  BLOCKED_BY: 'Blocked by',
  BEFORE: 'Before',
  AFTER: 'After',
  PART_OF: 'Part of',
  CONTAINS: 'Contains',
  RELATED: 'Related',
};

/** Search's address for the matters with a tag. */
export const tagSearch = (tag: string): string => `/matters/search?tag=${encodeURIComponent(tag)}`;

/**
 * A matter's page: its time, its tags, its outcome, its links, the actions, its timeline (the
 * matter's own items) and, for a recurring matter, its occurrences with their items.
 */
export function MatterPage({ token, id, onSessionExpired, go }: Props) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [matter, setMatter] = useState<Matter | null | undefined>(undefined);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const reload = useCallback(() => run(async () => setMatter(await getMatter(token, id))), [run, token, id]);
  useEffect(() => {
    void reload();
  }, [reload]);

  /** Runs a change; when it is accepted, reloads the page (or does what `after` says). */
  const change = async (action: () => Promise<{ userErrors: UserError[] }>, after: () => void = () => void reload()) => {
    if (succeeded(await run(action))) after();
  };
  const remove = (item: MatterItem) => void change(() => removeItem(token, item.id));
  const done = () => {
    setSheet(null);
    void reload();
  };
  const sheetProps = { token, run, succeeded, busy, error, onClose: () => setSheet(null) };

  const back = <Back to="/matters" label="Matters" navigate={go} />;
  if (matter === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (matter === null) return <>{back}<p className="muted">No such matter.</p></>;

  const recurring = matter.time.recurrence !== null;
  // A recurring matter's occurrence items are shown with their occurrence.
  const items: MatterItem[] = matter.items;
  const ownItems = recurring ? items.filter((item) => item.occurrence === null) : items;
  const open = matter.status === 'OPEN' || matter.status === 'PAST';
  const deadline = matter.time.kind === 'DEADLINE' && matter.time.date !== null && matter.status === 'OPEN' ? countdown(matter.time.date, today()) : null;
  const waiting = new Set(matter.waitsFor.map((m) => m.id));

  return (
    <>
      {back}
      <PageHead title={matter.title} sub={when(matter.time)} />
      <div className="opts">
        {deadline !== null && <Pill tone={deadline.heat === 'hot' ? 'bad' : deadline.heat === 'warm' ? 'warn' : 'plain'}>{deadline.text}</Pill>}
        {recurring && <Pill tone="plain">repeats {matter.time.recurrence?.text}</Pill>}
        {matter.status === 'CLOSED' && <Pill tone="ok">Closed</Pill>}
        {matter.status === 'PAST' && <Pill tone="plain">Over</Pill>}
        {matter.status === 'DELETED' && <Pill tone="bad">Deleted</Pill>}
        {matter.snoozedUntil !== null && <Pill tone="plain">quiet until {shortDay(matter.snoozedUntil)}</Pill>}
      </div>
      {matter.tags.length > 0 && (
        <div className="chips wrap" aria-label="Tags">
          {matter.tags.map((tag) => (
            <button key={tag} onClick={() => go(tagSearch(tag))}>
              #{tag}
            </button>
          ))}
        </div>
      )}
      <ErrorNote message={error} />

      {matter.outcome !== null && (
        <div className="card">
          <Facts facts={[['Outcome', matter.outcome]]} />
        </div>
      )}

      <div className="opts">
        {matter.status === 'DELETED' ? (
          <button className="btn primary" disabled={busy} onClick={() => void change(() => restoreMatter(token, matter.id))}>
            Restore
          </button>
        ) : (
          <>
            {!recurring && open && (
              <button className="btn primary" onClick={() => setSheet('close')}>
                Close…
              </button>
            )}
            {matter.status === 'CLOSED' && (
              <button className="btn" disabled={busy} onClick={() => void change(() => reopenMatter(token, matter.id))}>
                Reopen
              </button>
            )}
            <button className="btn" onClick={() => setSheet('note')}>
              Note
            </button>
            <button className="btn" onClick={() => setSheet('link')}>
              Link
            </button>
            <button className="btn" onClick={() => setSheet('file')}>
              File
            </button>
            <button className="btn" onClick={() => setSheet('link-matter')}>
              Link a matter
            </button>
            <button className="btn" onClick={() => setSheet('tags')}>
              Tags
            </button>
            {matter.time.kind !== 'NONE' && open && (
              <button className="btn" onClick={() => setSheet('snooze')}>
                Quiet
              </button>
            )}
            <button className="btn danger" onClick={() => setConfirmDelete(true)}>
              Delete
            </button>
          </>
        )}
      </div>
      {confirmDelete && (
        <div className="confirm">
          Delete {matter.title}?
          <button className="btn danger" disabled={busy} onClick={() => void change(() => deleteMatter(token, matter.id), () => go('/matters'))}>
            Really delete
          </button>
          <button className="btn quiet" onClick={() => setConfirmDelete(false)}>
            Keep
          </button>
        </div>
      )}

      {matter.links.length > 0 && (
        <Section title="Linked matters">
          {matter.links.map((link) => (
            <a
              key={`${link.kind}-${link.matter.id}`}
              className="r link"
              href={`/matters/${link.matter.id}`}
              onClick={(e) => {
                e.preventDefault();
                go(`/matters/${link.matter.id}`);
              }}
            >
              <div className="t">
                <b>{link.matter.title}</b>
                <span>
                  {LINK_LABEL[link.kind]}
                  {link.matter.status === 'CLOSED' ? ' · closed' : link.matter.time.kind === 'NONE' ? '' : ` · ${when(link.matter.time)}`}
                </span>
              </div>
              {link.kind === 'BLOCKED_BY' && waiting.has(link.matter.id) && <Pill tone="warn">waiting</Pill>}
            </a>
          ))}
        </Section>
      )}

      <Section title="Timeline">
        {ownItems.length === 0 ? <p className="muted empty">Nothing yet: add notes, links, files and screenshots as they come.</p> : <Timeline items={ownItems} token={token} onRemove={remove} run={run} />}
      </Section>

      {recurring && (
        <Section title="Occurrences">
          {matter.occurrences.map((occurrence) => {
            const next = occurrence.date === matter.nextOccurrence;
            return (
              <details key={occurrence.date} className="occ" open={next || occurrence.items.length > 0}>
                <summary>
                  <b>
                    {shortDay(occurrence.date)}
                    {next ? ' · next' : ''}
                  </b>{' '}
                  {occurrence.years !== null ? `${years(occurrence.years, matter.time.countStyle)} · ` : ''}
                  {occurrence.items.length} {occurrence.items.length === 1 ? 'item' : 'items'}
                </summary>
                {occurrence.items.length === 0 ? <p className="muted empty">Nothing kept for this day.</p> : <Timeline items={occurrence.items} token={token} onRemove={remove} run={run} />}
              </details>
            );
          })}
        </Section>
      )}

      {sheet === 'note' && <NoteSheet {...sheetProps} matterId={matter.id} onAdded={done} />}
      {sheet === 'link' && <LinkSheet {...sheetProps} matterId={matter.id} onAdded={done} />}
      {sheet === 'file' && <FileSheet {...sheetProps} matterId={matter.id} onAdded={done} />}
      {sheet === 'link-matter' && <LinkMatterSheet {...sheetProps} matter={matter} onLinked={done} />}
      {sheet === 'tags' && <TagsSheet {...sheetProps} matter={matter} onSaved={done} />}
      {sheet === 'close' && <CloseSheet {...sheetProps} matter={matter} onClosed={done} />}
      {sheet === 'snooze' && <SnoozeSheet {...sheetProps} matter={matter} onSnoozed={done} />}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3>{title}</h3>
      <div className="card list">{children}</div>
    </section>
  );
}

const ITEM_SIGN = (item: MatterItem): string => (item.kind === 'NOTE' ? '✎' : item.kind === 'LINK' ? '↗' : item.mediaType?.startsWith('image/') ? '▣' : '▤');

/** Items newest first: notes, links, files (pictures shown), each removable. */
function Timeline({ items, token, onRemove, run }: { items: MatterItem[]; token: string; onRemove: (item: MatterItem) => void; run: Run }) {
  return (
    <>
      {items.map((item) => (
        <div key={item.id} className="r step">
          <span className="ic svc-matters" aria-hidden="true">
            {ITEM_SIGN(item)}
          </span>
          <div className="t wrap">
            {item.kind === 'NOTE' && <b className="prose note">{item.text}</b>}
            {item.kind === 'LINK' && item.url !== null && (
              <b>
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {item.title ?? shortUrl(item.url)}
                </a>
              </b>
            )}
            {item.kind === 'FILE' && item.fileId !== null && <FileItem item={item} token={token} run={run} />}
            <span>
              {moment(item.createdAt)}
              {item.kind === 'LINK' && item.url !== null && ` · ${shortUrl(item.url)}`}
            </span>
          </div>
          <button className="btn quiet small" onClick={() => onRemove(item)} aria-label="Remove from the timeline">
            ✕
          </button>
        </div>
      ))}
    </>
  );
}

/** A file: a picture is shown (loaded through the file route); any file opens on a tap. */
function FileItem({ item, token, run }: { item: MatterItem; token: string; run: Run }) {
  const [url, setUrl] = useState<string | null>(null);
  const image = item.mediaType?.startsWith('image/') === true;
  useEffect(() => {
    if (!image || item.fileId === null) return;
    let objectUrl: string | null = null;
    void downloadFile(token, item.fileId)
      .then((blob) => setUrl((objectUrl = URL.createObjectURL(blob))))
      .catch(() => undefined);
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
  const size = item.size !== null ? ` · ${Math.max(1, Math.round(item.size / 1024))} KB` : '';
  return (
    <>
      <b>
        <button onClick={open}>{item.name ?? 'file'}</button>
      </b>
      {image && url !== null && (
        <button onClick={open} aria-label={`Open ${item.name ?? 'the picture'}`}>
          <img className="preview" src={url} alt={item.name ?? ''} />
        </button>
      )}
      <span>
        {item.mediaType ?? 'file'}
        {size} · in Drive
      </span>
    </>
  );
}
