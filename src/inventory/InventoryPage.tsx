import { webAddress } from '@tkotosz/adventure-kit/ui';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { SessionExpired } from '../api.ts';
import { directoryOf } from '../files/api.ts';
import { kitPath } from '../kits/kits.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { PhotoChoice, SmallPhoto, usePhotos } from '../site/ItemPhoto.tsx';
import { PHOTO_UNKNOWN, photoChosen, withoutAnswer } from '../site/words.ts';
import { Link } from '../ui/Link.tsx';
import { Chips, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  addLink,
  addNote,
  changesOf,
  chooseSitePhoto,
  createItem,
  deleteItem,
  formOf,
  getItem,
  getPurchase,
  GONE_STATUSES,
  inputOf,
  listCategories,
  listDeadlines,
  listItems,
  listPurchases,
  makeOf,
  markGone,
  markInUse,
  money,
  removeEntry,
  restoreItem,
  spending,
  STATUS_LABEL,
  updateItem,
  type Category,
  type Connection,
  type Deadline,
  type InventoryFile,
  type Item,
  type ItemFilter,
  type ItemForm,
  type ItemStatus,
  type ItemSummary,
  type Purchase,
  type SpendingGroup,
  type StatusFilter,
} from './api.ts';
import { InventoryHead, type InventoryTab } from './InventoryHead.tsx';
import { WeightInput } from './WeightInput.tsx';
import { weightText } from './weights.ts';

const TABS: InventoryTab[] = ['purchases', 'deadlines', 'spending'];

/**
 * Inventory: what the owner has, the purchases they came from, warranties and returns ending, and
 * spending. `?item=<id>` and `?purchase=<id>` open one; `?new` the form for a new thing; `?tab=`
 * a tab. The kits, a tab too, are pages of their own (`src/kits/`).
 */
export function InventoryPage(props: PageProps) {
  const { search, navigate } = props;
  const item = search.get('item');
  const purchase = search.get('purchase');
  if (item !== null) return <ItemView {...props} id={item} />;
  if (purchase !== null) return <PurchaseView {...props} id={purchase} />;
  const tab = TABS.find((t) => t === search.get('tab')) ?? 'items';
  return (
    <>
      <InventoryHead tab={tab} navigate={navigate}>
        <button className="btn primary" onClick={() => navigate(`/inventory?${tab === 'items' ? '' : `tab=${tab}&`}new`)}>
          Add
        </button>
      </InventoryHead>
      {tab === 'items' && <Items {...props} />}
      {tab === 'purchases' && <Purchases {...props} />}
      {tab === 'deadlines' && <Deadlines {...props} />}
      {tab === 'spending' && <Spending {...props} />}
      {search.has('new') && <NewItem {...props} onClose={() => navigate(tab === 'items' ? '/inventory' : `/inventory?tab=${tab}`)} />}
    </>
  );
}

const itemLink = (navigate: (to: string) => void, id: string) => (e: { preventDefault: () => void }) => {
  e.preventDefault();
  navigate(`/inventory?item=${encodeURIComponent(id)}`);
};

function ItemRow({ item, navigate }: { item: ItemSummary; navigate: (to: string) => void }) {
  const sub = [makeOf(item), item.category?.name, item.location].filter((part) => part !== null && part !== undefined && part !== '').join(' · ');
  return (
    <a className="r link" href={`/inventory?item=${item.id}`} onClick={itemLink(navigate, item.id)}>
      <div className="t">
        <b>
          {item.name}
          {item.quantity > 1 ? ` ×${item.quantity}` : ''}
        </b>
        {sub !== '' && <span>{sub}</span>}
      </div>
      <div className="end">{item.status === 'IN_USE' ? money(item.price) : <Pill tone="plain">{STATUS_LABEL[item.status]}</Pill>}</div>
    </a>
  );
}

function Items({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [filter, setFilter] = useState<ItemFilter>({ categoryId: null, status: 'IN_USE', location: null, query: null });
  const [text, setText] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [page, setPage] = useState<Connection<ItemSummary> | null>(null);

  const reload = useCallback(() => run(async () => setPage(await listItems(token, filter, null))), [run, token, filter]);
  useEffect(() => void reload(), [reload]);
  useEffect(() => void run(async () => setCategories(await listCategories(token))), [run, token]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listItems(token, filter, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  return (
    <>
      <form
        className="searchbar"
        onSubmit={(e) => {
          e.preventDefault();
          setFilter({ ...filter, query: text.trim() === '' ? null : text.trim() });
        }}
      >
        <input type="search" placeholder="Name, brand, model, serial number" aria-label="Find a thing" value={text} onChange={(e) => setText(e.target.value)} />
        <select aria-label="Category" value={filter.categoryId ?? ''} onChange={(e) => setFilter({ ...filter, categoryId: e.target.value === '' ? null : e.target.value })} style={{ width: 'auto' }}>
          <option value="">Every category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.inUseCount})
            </option>
          ))}
        </select>
      </form>
      <Chips<StatusFilter>
        label="Status"
        value={filter.status}
        choices={[
          { value: 'IN_USE', label: 'In use' },
          { value: 'GONE', label: 'Gone' },
          { value: 'ANY', label: 'All' },
        ]}
        onChange={(status) => setFilter({ ...filter, status })}
      />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {page !== null && (
        <div className="card list">
          <p className="muted empty">{page.totalCount} things</p>
          {page.nodes.map((item) => (
            <ItemRow key={item.id} item={item} navigate={navigate} />
          ))}
          {page.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Purchases({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [query, setQuery] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [page, setPage] = useState<Connection<Purchase> | null>(null);

  const reload = useCallback(() => run(async () => setPage(await listPurchases(token, query, null))), [run, token, query]);
  useEffect(() => void reload(), [reload]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listPurchases(token, query, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  return (
    <>
      <form
        className="searchbar"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(text.trim() === '' ? null : text.trim());
        }}
      >
        <input type="search" placeholder="Shop, order number, thing" aria-label="Find a purchase" value={text} onChange={(e) => setText(e.target.value)} />
      </form>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">No purchases.</p>}
          {page.nodes.map((p) => (
            <a
              key={p.id}
              className="r link"
              href={`/inventory?purchase=${p.id}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/inventory?purchase=${encodeURIComponent(p.id)}`);
              }}
            >
              <div className="t">
                <b>{p.shop}</b>
                <span>{p.items.map((i) => i.name).join(', ') || 'no things'}</span>
              </div>
              <div className="end">
                {money(p.total)}
                <br />
                {p.orderedOn}
              </div>
            </a>
          ))}
          {page.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Deadlines({ token, navigate, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [days, setDays] = useState(90);
  const [deadlines, setDeadlines] = useState<Deadline[] | null>(null);
  const reload = useCallback(() => run(async () => setDeadlines(await listDeadlines(token, days))), [run, token, days]);
  useEffect(() => void reload(), [reload]);
  return (
    <>
      <Chips
        label="Within"
        value={days}
        choices={[30, 90, 365].map((d) => ({ value: d, label: d === 365 ? 'A year' : `${d} days` }))}
        onChange={setDays}
      />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {deadlines !== null && (
        <div className="card list">
          {deadlines.length === 0 && <p className="muted empty">No warranty or return ends within {days} days.</p>}
          {deadlines.map((d) => (
            <a key={`${d.kind}:${d.item.id}`} className="r link" href={`/inventory?item=${d.item.id}`} onClick={itemLink(navigate, d.item.id)}>
              <div className="t">
                <b>{d.item.name}</b>
                <span>
                  {d.kind === 'WARRANTY' ? 'Warranty ends' : 'Return by'} {d.date}
                </span>
              </div>
              <div className="end">
                <Pill tone={d.daysLeft <= 14 ? 'bad' : d.daysLeft <= 45 ? 'warn' : 'plain'}>{d.daysLeft === 0 ? 'today' : `${d.daysLeft} days`}</Pill>
              </div>
            </a>
          ))}
        </div>
      )}
    </>
  );
}

function Spending({ token, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [groupBy, setGroupBy] = useState<'YEAR' | 'CATEGORY'>('YEAR');
  const [groups, setGroups] = useState<SpendingGroup[] | null>(null);
  const reload = useCallback(() => run(async () => setGroups(await spending(token, groupBy, null))), [run, token, groupBy]);
  useEffect(() => void reload(), [reload]);
  return (
    <>
      <Chips
        label="By"
        value={groupBy}
        choices={[
          { value: 'YEAR', label: 'By year' },
          { value: 'CATEGORY', label: 'By category' },
        ]}
        onChange={setGroupBy}
      />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {groups !== null && (
        <div className="card list">
          {groups.length === 0 && <p className="muted empty">No prices recorded.</p>}
          {groups.map((g, i) => (
            <div key={`${g.year ?? g.category?.id ?? 'none'}:${i}`} className="r">
              <div className="t">
                <b>{groupBy === 'YEAR' ? (g.year ?? 'No date') : (g.category?.name ?? 'No category')}</b>
                <span>{g.itemCount} things</span>
              </div>
              <div className="end">{g.totals.map(money).join(' + ')}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** A file the inventory keeps (receipt, manual, photo): opened in Files. */
function FileLink({ file, navigate }: { file: InventoryFile; navigate: (to: string) => void }) {
  const to = `/browse?path=${encodeURIComponent(directoryOf(file.path))}&file=${encodeURIComponent(file.fileId)}`;
  return (
    <a
      href={to}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      {file.name}
    </a>
  );
}

type ItemEntry = Item['entries'][number];
const isPhoto = (entry: ItemEntry): entry is ItemEntry & { file: InventoryFile } => entry.kind === 'FILE' && entry.file?.role === 'PHOTO';

function ItemView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [item, setItem] = useState<Item | null | undefined>(undefined);
  const [sheet, setSheet] = useState<'change' | 'gone' | 'note' | 'link' | 'delete' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** A choice of the photo had no answer, and the item could not be loaded again either: what it says of the chosen one may be wrong. */
  const [isPhotoUnknown, setIsPhotoUnknown] = useState(false);

  const show = useCallback((now: Item | null) => {
    setItem(now);
    setIsPhotoUnknown(false);
  }, []);
  const reload = useCallback(() => run(async () => show(await getItem(token, id))), [run, show, token, id]);
  useEffect(() => void reload(), [reload]);

  const apply = async (call: () => Promise<{ item: Item | null; userErrors: { message: string }[] }>, message: string) => {
    // what was said of the change before may not be true after this one
    setNotice(null);
    const result = await run(call);
    if (succeeded(result as Parameters<typeof succeeded>[0]) && result !== undefined) {
      if (result.item !== null) show(result.item);
      setSheet(null);
      setNotice(message);
    }
  };

  const photos = usePhotos(token, onSessionExpired);
  /** Without an answer it may have been done all the same: the page must not say that visitors see another photo than they do. */
  const choose = (entryId: string | null) =>
    apply(
      async () => {
        try {
          return await chooseSitePhoto(token, id, entryId);
        } catch (e) {
          if (e instanceof SessionExpired) throw e;
          await getItem(token, id).then(show, () => setIsPhotoUnknown(true));
          throw new Error(withoutAnswer(e instanceof Error ? e.message : String(e), 'show', undefined));
        }
      },
      photoChosen(entryId !== null),
    );

  const back = (
    <a
      className="back"
      href="/inventory"
      onClick={(e) => {
        e.preventDefault();
        history.length > 1 ? history.back() : navigate('/inventory');
      }}
    >
      ‹ Inventory
    </a>
  );
  if (item === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (item === null) return <>{back}<p className="muted">This thing is not in the inventory.</p></>;

  const gone = item.status !== 'IN_USE';
  const official = webAddress(item.officialLink?.url ?? '');
  return (
    <>
      {back}
      <PageHead title={item.name} sub={[makeOf(item), item.category?.name].filter((p) => p !== '' && p !== undefined).join(' · ')}>
        {item.deletedAt === null && (
          <button className="btn" onClick={() => setSheet('change')}>
            Change
          </button>
        )}
      </PageHead>
      <ErrorNote message={error} />
      <ErrorNote message={isPhotoUnknown ? PHOTO_UNKNOWN : null} onRetry={() => void reload()} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      <div className="card">
        <Facts
          facts={[
            ['Status', gone ? `${STATUS_LABEL[item.status]}${item.goneOn === null ? '' : ` on ${item.goneOn}`}${item.goneAmount === null ? '' : ` for ${money(item.goneAmount)}`}` : 'In use'],
            ['Quantity', item.quantity > 1 ? item.quantity : null],
            ['Where', item.location],
            ['Got', [item.acquired === 'BOUGHT' ? 'bought' : item.acquired === 'GIFT' ? 'a gift' : 'other', item.acquiredOn].filter((p) => p !== null).join(', ')],
            ['Price', money(item.price)],
            ['Warranty until', item.warrantyUntil === null ? null : `${item.warrantyUntil}${item.warrantyNote === null ? '' : ` (${item.warrantyNote})`}`],
            ['Return by', item.returnBy],
            ['Serial number', item.serialNumber],
            ['Weight', item.weight === null ? null : `${weightText(item.weight)}${item.quantity > 1 ? ', one of them' : ''}`],
            [
              'Official page',
              official === null ? null : (
                <a href={official} target="_blank" rel="noreferrer">
                  {new URL(official).hostname.replace(/^www\./, '')} ↗
                </a>
              ),
            ],
            [
              'In the kits',
              item.kits.length === 0 ? null : (
                <span className="pills">
                  {item.kits.map((kit) => (
                    <Link key={kit.id} className="pill" to={kitPath(kit.id)} navigate={navigate}>
                      {kit.name}
                    </Link>
                  ))}
                </span>
              ),
            ],
            ['About it', item.about === null ? null : <span className="prose">{item.about}</span>],
            ['Details', item.details === null ? null : <span className="prose">{item.details}</span>],
            ['In the bin since', item.deletedAt === null ? null : new Date(item.deletedAt).toLocaleDateString('en-GB')],
          ]}
        />
      </div>

      {item.purchase !== null && (
        <Section title="Purchase">
          <a
            className="r link"
            href={`/inventory?purchase=${item.purchase.id}`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/inventory?purchase=${encodeURIComponent(item.purchase!.id)}`);
            }}
          >
            <div className="t">
              <b>{item.purchase.shop}</b>
              <span>
                {item.purchase.orderedOn}
                {item.purchase.orderNumber === null ? '' : ` · ${item.purchase.orderNumber}`}
              </span>
            </div>
            <div className="end">{money(item.purchase.total)}</div>
          </a>
          {item.purchaseFiles.map((f) => (
            <div key={f.id} className="r">
              <div className="t">
                <b>
                  <FileLink file={f} navigate={navigate} />
                </b>
                <span>{f.role.toLowerCase()}</span>
              </div>
            </div>
          ))}
        </Section>
      )}

      <Section title="Notes, links and files">
        {item.entries.length === 0 && <p className="muted empty">Nothing yet.</p>}
        {item.entries.some(isPhoto) && <p className="muted site-photo-about">Visitors of your site see only the photo you choose, where this is in a kit you show there.</p>}
        {item.entries.map((entry) => (
          <div key={entry.id} className="r">
            {isPhoto(entry) && <SmallPhoto fileId={entry.file.fileId} pictures={photos} />}
            <div className="t">
              {entry.kind === 'NOTE' && <span className="prose" style={{ whiteSpace: 'pre-wrap', color: 'var(--text)', fontSize: 14 }}>{entry.text}</span>}
              {entry.kind === 'LINK' && (
                <b>
                  <a href={entry.url ?? '#'} target="_blank" rel="noreferrer">
                    {entry.title ?? entry.url} ↗
                  </a>
                </b>
              )}
              {entry.kind === 'FILE' && entry.file !== null && (
                <b>
                  <FileLink file={entry.file} navigate={navigate} />
                </b>
              )}
              <span>{new Date(entry.createdAt).toLocaleDateString('en-GB')}</span>
              {isPhoto(entry) && item.deletedAt === null && <PhotoChoice name={entry.file.name} isChosen={!isPhotoUnknown && item.sitePhoto?.id === entry.id} busy={busy} onChoose={(isChosen) => void choose(isChosen ? entry.id : null)} />}
            </div>
            <button className="btn quiet small" aria-label="Remove" disabled={busy} onClick={() => void apply(() => removeEntry(token, entry.id), 'Removed.')}>
              ✕
            </button>
          </div>
        ))}
        {item.deletedAt === null && (
          <div className="opts">
            <button className="btn small" onClick={() => setSheet('note')}>
              Add a note
            </button>
            <button className="btn small" onClick={() => setSheet('link')}>
              Add a link
            </button>
          </div>
        )}
      </Section>

      <div className="opts">
        {item.deletedAt !== null ? (
          <button className="btn primary" disabled={busy} onClick={() => void apply(() => restoreItem(token, item.id), 'Restored.')}>
            Restore
          </button>
        ) : (
          <>
            {gone ? (
              <button className="btn" disabled={busy} onClick={() => void apply(() => markInUse(token, item.id), 'In use again.')}>
                Back in use
              </button>
            ) : (
              <button className="btn" onClick={() => setSheet('gone')}>
                No longer have it
              </button>
            )}
            <button className="btn danger" onClick={() => setSheet('delete')}>
              Delete
            </button>
          </>
        )}
      </div>
      {sheet === 'delete' && (
        <div className="confirm">
          Move {item.name} to the bin?
          <button className="btn danger" disabled={busy} onClick={() => void apply(() => deleteItem(token, item.id), 'In the bin.')}>
            Move to the bin
          </button>
          <button className="btn quiet" onClick={() => setSheet(null)}>
            Keep
          </button>
        </div>
      )}

      {sheet === 'change' && (
        <Sheet title={`Change ${item.name}`} onClose={() => setSheet(null)}>
          <ItemFields initial={formOf(item)} busy={busy} submit="Save" onSubmit={(form) => apply(() => updateItem(token, item.id, changesOf(formOf(item), form)), 'Saved.')} />
          <ErrorNote message={error} />
        </Sheet>
      )}
      {sheet === 'gone' && <GoneSheet item={item} busy={busy} error={error} onClose={() => setSheet(null)} onGone={(input) => apply(() => markGone(token, { itemId: item.id, ...input }), 'Marked as gone.')} />}
      {sheet === 'note' && (
        <TextSheet title="Add a note" label="Note" multiline busy={busy} error={error} onClose={() => setSheet(null)} onSave={(value) => apply(() => addNote(token, item.id, value), 'Note added.')} />
      )}
      {sheet === 'link' && (
        <TextSheet title="Add a link" label="Address (https://…)" busy={busy} error={error} onClose={() => setSheet(null)} onSave={(value) => apply(() => addLink(token, item.id, value, null), 'Link added.')} />
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="more-title">{title}</h2>
      <div className="card list">{children}</div>
    </section>
  );
}

function PurchaseView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { error, run } = useApi(onSessionExpired);
  const [purchase, setPurchase] = useState<Purchase | null | undefined>(undefined);
  const reload = useCallback(() => run(async () => setPurchase(await getPurchase(token, id))), [run, token, id]);
  useEffect(() => void reload(), [reload]);
  const back = (
    <a
      className="back"
      href="/inventory?tab=purchases"
      onClick={(e) => {
        e.preventDefault();
        navigate('/inventory?tab=purchases');
      }}
    >
      ‹ Purchases
    </a>
  );
  if (purchase === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (purchase === null) return <>{back}<p className="muted">This purchase is not in the inventory.</p></>;
  return (
    <>
      {back}
      <PageHead title={purchase.shop} sub={purchase.orderedOn} />
      <div className="card">
        <Facts
          facts={[
            ['Total', money(purchase.total)],
            ['Seller', purchase.seller],
            ['Order number', purchase.orderNumber],
            [
              'Order',
              purchase.orderLink === null ? null : (
                <a href={purchase.orderLink} target="_blank" rel="noreferrer">
                  Open at the shop ↗
                </a>
              ),
            ],
          ]}
        />
      </div>
      <Section title="Things">
        {purchase.items.length === 0 && <p className="muted empty">No things.</p>}
        {purchase.items.map((item) => (
          <ItemRow key={item.id} item={item} navigate={navigate} />
        ))}
      </Section>
      {purchase.files.length > 0 && (
        <Section title="Files">
          {purchase.files.map((f) => (
            <div key={f.id} className="r">
              <div className="t">
                <b>
                  <FileLink file={f} navigate={navigate} />
                </b>
                <span>{f.role.toLowerCase()}</span>
              </div>
            </div>
          ))}
        </Section>
      )}
    </>
  );
}

function NewItem({ token, navigate, onSessionExpired, onClose }: PageProps & { onClose: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  return (
    <Sheet title="New thing" onClose={onClose}>
      <ItemFields
        initial={formOf(null)}
        busy={busy}
        submit="Add"
        onSubmit={async (form) => {
          const result = await run(() => createItem(token, inputOf(form)));
          if (succeeded(result) && result?.item != null) navigate(`/inventory?item=${encodeURIComponent(result.item.id)}`);
        }}
      />
      <ErrorNote message={error} />
    </Sheet>
  );
}

function ItemFields({ initial, busy, submit, onSubmit }: { initial: ItemForm; busy: boolean; submit: string; onSubmit: (form: ItemForm) => Promise<void> }) {
  const [form, setForm] = useState(initial);
  const field = (name: keyof ItemForm) => ({ value: form[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) });
  const send = (e: FormEvent) => {
    e.preventDefault();
    void onSubmit(form);
  };
  return (
    <form className="form" onSubmit={send}>
      <label>
        Name
        <input required {...field('name')} />
      </label>
      <div className="two">
        <label>
          Brand
          <input {...field('brand')} />
        </label>
        <label>
          Model
          <input {...field('model')} />
        </label>
      </div>
      <div className="two">
        <label>
          Category
          <input placeholder="a new name makes one" {...field('category')} />
        </label>
        <label>
          Where it is
          <input {...field('location')} />
        </label>
      </div>
      <div className="two">
        <label>
          Got on
          <input type="date" {...field('acquiredOn')} />
        </label>
        <label>
          Quantity
          <input inputMode="numeric" {...field('quantity')} />
        </label>
      </div>
      <div className="two">
        <label>
          Price
          <input inputMode="decimal" {...field('price')} />
        </label>
        <label>
          Currency
          <input {...field('currency')} />
        </label>
      </div>
      <div className="two">
        <label>
          Warranty until
          <input type="date" {...field('warrantyUntil')} />
        </label>
        <label>
          Return by
          <input type="date" {...field('returnBy')} />
        </label>
      </div>
      <label>
        Serial number
        <input {...field('serialNumber')} />
      </label>
      <div className="two">
        <label>
          Weight of one, in grams
          <WeightInput value={form.weight} onChange={(weight) => setForm({ ...form, weight })} />
        </label>
        <label>
          The weight is
          <select {...field('weightFrom')}>
            <option value="SCALE">weighed at home</option>
            <option value="MAKER">from the maker</option>
          </select>
        </label>
      </div>
      <label>
        Official page
        <input type="url" placeholder="https://…" {...field('officialLink')} />
      </label>
      <label>
        About it, in a sentence (may be shown to others)
        <textarea rows={2} maxLength={500} {...field('about')} />
      </label>
      <label>
        Details
        <textarea rows={3} {...field('details')} />
      </label>
      <button className="btn primary" disabled={busy || form.name.trim() === ''}>
        {submit}
      </button>
    </form>
  );
}

function GoneSheet({
  item,
  busy,
  error,
  onClose,
  onGone,
}: {
  item: Item;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onGone: (input: { status: ItemStatus; on: string | null; amount: { amount: string } | null }) => Promise<void>;
}) {
  const [status, setStatus] = useState<ItemStatus>('SOLD');
  const [on, setOn] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  return (
    <Sheet title={`${item.name}: no longer have it`} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void onGone({ status, on: on === '' ? null : on, amount: amount.trim() === '' ? null : { amount: amount.trim().replace(/\s/g, '').replace(',', '.') } });
        }}
      >
        <div className="opts">
          {GONE_STATUSES.map((s) => (
            <button key={s} type="button" className={`btn${s === status ? ' primary' : ''}`} onClick={() => setStatus(s)}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="two">
          <label>
            On
            <input type="date" value={on} onChange={(e) => setOn(e.target.value)} />
          </label>
          {(status === 'SOLD' || status === 'RETURNED') && (
            <label>
              {status === 'SOLD' ? 'Sold for' : 'Refunded'}
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
          )}
        </div>
        <button className="btn primary" disabled={busy}>
          Save
        </button>
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}

function TextSheet({
  title,
  label,
  multiline = false,
  busy,
  error,
  onClose,
  onSave,
}: {
  title: string;
  label: string;
  multiline?: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (value: string) => Promise<void>;
}) {
  const [value, setValue] = useState('');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim() !== '') void onSave(value.trim());
        }}
      >
        <label>
          {label}
          {multiline ? <textarea rows={4} value={value} onChange={(e) => setValue(e.target.value)} /> : <input value={value} onChange={(e) => setValue(e.target.value)} />}
        </label>
        <button className="btn primary" disabled={busy || value.trim() === ''}>
          Save
        </button>
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}
