import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { directoryOf } from '../files/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  addManualBill,
  amount,
  assignBill,
  billTitle,
  changeRecurringAmount,
  createProperty,
  createStatement,
  defineRecurring,
  deleteBill,
  deleteStatement,
  endRecurring,
  getBill,
  getCosts,
  getRecurring,
  getStatement,
  listBills,
  listProperties,
  listStatements,
  markHandledOutside,
  markStatementPaid,
  markStatementSent,
  monthEnd,
  monthOf,
  period,
  STATUS_LABEL,
  TYPE_LABEL,
  TYPES,
  unmarkHandledOutside,
  type Bill,
  type BillState,
  type BillType,
  type Connection,
  type Costs,
  type Frequency,
  type Grouping,
  type Property,
  type RecurringCosts,
  type Statement,
  type StatementStatus,
} from './api.ts';

type Tab = 'statements' | 'bills' | 'costs' | 'recurring' | 'properties';
const TABS: { value: Tab; label: string }[] = [
  { value: 'statements', label: 'Statements' },
  { value: 'bills', label: 'Bills' },
  { value: 'costs', label: 'Costs' },
  { value: 'recurring', label: 'Recurring' },
  { value: 'properties', label: 'Properties' },
];

const toneOf = (status: StatementStatus) => (status === 'DRAFT' ? 'warn' : status === 'SENT' ? 'plain' : status === 'PAID' ? 'ok' : 'bad');

/**
 * Bills: the statements for the rented flats, the bills that came in, what everything costs, the
 * recurring costs and the properties. `?statement=<id>` opens a statement, `?bill=<id>` a bill,
 * `?new` the form for a bill by hand; `?tab=` a tab, `?status=` a statement status.
 */
export function BillsPage(props: PageProps) {
  const { search, navigate } = props;
  const statement = search.get('statement');
  if (statement !== null) return <StatementView {...props} id={statement} />;
  const tab = (TABS.find((t) => t.value === search.get('tab'))?.value ?? 'statements') as Tab;
  const here = tab === 'statements' ? '/bills' : `/bills?tab=${tab}`;
  const bill = search.get('bill');
  return (
    <>
      <PageHead title="Bills">
        <button className="btn primary" onClick={() => navigate(`${here}${here.includes('?') ? '&' : '?'}new`)}>
          Bill by hand
        </button>
      </PageHead>
      <Chips label="Part" value={tab} choices={TABS} onChange={(next) => navigate(next === 'statements' ? '/bills' : `/bills?tab=${next}`)} />
      {tab === 'statements' && <Statements {...props} />}
      {tab === 'bills' && <Bills {...props} />}
      {tab === 'costs' && <CostsView {...props} />}
      {tab === 'recurring' && <Recurring {...props} />}
      {tab === 'properties' && <Properties {...props} />}
      {bill !== null && <BillSheet {...props} id={bill} onClose={() => navigate(here)} />}
      {search.has('new') && <ManualBill {...props} onClose={() => navigate(here)} />}
    </>
  );
}

function useProperties(token: string, run: <T>(action: () => Promise<T>) => Promise<T | undefined>) {
  const [properties, setProperties] = useState<Property[]>([]);
  const reload = useCallback(() => run(async () => setProperties(await listProperties(token))), [run, token]);
  useEffect(() => void reload(), [reload]);
  return { properties, reload };
}

function Statements({ token, search, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const initial = search.get('status') as StatementStatus | null;
  const [status, setStatus] = useState<StatementStatus | null>(initial !== null && initial in STATUS_LABEL ? initial : null);
  const [page, setPage] = useState<Connection<Statement> | null>(null);
  const [creating, setCreating] = useState(false);
  const { properties } = useProperties(token, run);

  const reload = useCallback(() => run(async () => setPage(await listStatements(token, status, null))), [run, token, status]);
  useEffect(() => void reload(), [reload]);

  return (
    <>
      <div className="toolbar">
        <Chips
          label="Status"
          value={status}
          choices={[{ value: null, label: 'All' }, ...(['DRAFT', 'SENT', 'PAID', 'VOID'] as StatementStatus[]).map((s) => ({ value: s as StatementStatus | null, label: STATUS_LABEL[s] }))]}
          onChange={setStatus}
        />
      </div>
      <div className="toolbar">
        <button className="btn" onClick={() => setCreating(true)}>
          New statement
        </button>
      </div>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">No statements.</p>}
          {page.nodes.map((s) => (
            <a
              key={s.id}
              className="r link"
              href={`/bills?statement=${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/bills?statement=${encodeURIComponent(s.id)}`);
              }}
            >
              <div className="t">
                <b>
                  {s.propertyName ?? 'A property'} · {s.month}
                </b>
                <span>{s.bills.length} bills</span>
              </div>
              <div className="end">
                {amount(s.total, s.currency)} <Pill tone={toneOf(s.status)}>{STATUS_LABEL[s.status]}</Pill>
              </div>
            </a>
          ))}
        </div>
      )}
      {creating && (
        <NewStatement
          token={token}
          properties={properties.filter((p) => !p.archived)}
          busy={busy}
          error={error}
          onClose={() => setCreating(false)}
          onCreate={async (input) => {
            const result = await run(() => createStatement(token, input));
            if (succeeded(result) && result?.statement != null) navigate(`/bills?statement=${encodeURIComponent(result.statement.id)}`);
          }}
          onSessionExpired={onSessionExpired}
        />
      )}
    </>
  );
}

function NewStatement({
  token,
  properties,
  busy,
  error,
  onClose,
  onCreate,
  onSessionExpired,
}: {
  token: string;
  properties: Property[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onCreate: (input: { propertyId: string; month: string; bills: { billId: string }[] }) => Promise<void>;
  onSessionExpired: () => void;
}) {
  const loading = useApi(onSessionExpired);
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? '');
  const [month, setMonth] = useState(monthOf(new Date()));
  const [bills, setBills] = useState<Bill[]>([]);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const { run } = loading;

  useEffect(() => {
    if (propertyId === '') return;
    void run(async () => {
      const page = await listBills(token, { propertyId, inStatement: false }, null);
      setBills(page.nodes.filter((b) => b.handledOutside === null));
      setChosen(new Set(page.nodes.filter((b) => b.handledOutside === null).map((b) => b.id)));
    });
  }, [run, token, propertyId]);

  return (
    <Sheet title="New statement" onClose={onClose}>
      <div className="form">
        <div className="two">
          <label>
            Property
            <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Month
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </label>
        </div>
        <div className="card list">
          {bills.length === 0 && <p className="muted empty">No bills of this property waiting for a statement.</p>}
          {bills.map((b) => (
            <label key={b.id} className="r check">
              <input
                type="checkbox"
                checked={chosen.has(b.id)}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(b.id);
                  else next.delete(b.id);
                  setChosen(next);
                }}
              />
              <div className="t">
                <b>{billTitle(b)}</b>
                <span>{period(b)}</span>
              </div>
              <div className="end">{amount(b.amountToPay ?? b.total, b.currency)}</div>
            </label>
          ))}
        </div>
        <button className="btn primary" disabled={busy || propertyId === '' || chosen.size === 0} onClick={() => void onCreate({ propertyId, month, bills: [...chosen].map((billId) => ({ billId })) })}>
          Make the draft
        </button>
      </div>
      <ErrorNote message={error ?? loading.error} />
    </Sheet>
  );
}

function StatementView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [statement, setStatement] = useState<Statement | null | undefined>(undefined);
  const [confirming, setConfirming] = useState<'sent' | 'delete' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const reload = useCallback(() => run(async () => setStatement(await getStatement(token, id))), [run, token, id]);
  useEffect(() => void reload(), [reload]);

  const back = (
    <a
      className="back"
      href="/bills"
      onClick={(e) => {
        e.preventDefault();
        navigate('/bills');
      }}
    >
      ‹ Statements
    </a>
  );
  if (statement === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (statement === null) return <>{back}<p className="muted">This statement is not in the hub.</p></>;
  const s = statement;
  const apply = async (call: () => Promise<{ statement: Statement | null; userErrors: { path: string[] | null; code: string; message: string }[] }>, message: string) => {
    const result = await run(call);
    if (succeeded(result)) {
      if (result?.statement != null) setStatement(result.statement);
      setConfirming(null);
      setNotice(message);
    }
  };

  return (
    <>
      {back}
      <PageHead title={`${s.propertyName ?? 'A property'} · ${s.month}`} sub={<Pill tone={toneOf(s.status)}>{STATUS_LABEL[s.status]}</Pill>} />
      <ErrorNote message={error} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      <div className="card list">
        {s.bills.map((b) => (
          <a
            key={b.bill.id}
            className="r link"
            href={`/bills?tab=bills&bill=${b.bill.id}`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/bills?tab=bills&bill=${encodeURIComponent(b.bill.id)}`);
            }}
          >
            <div className="t">
              <b>{billTitle(b.bill)}</b>
              <span>
                {period(b.bill)}
                {b.charge === 'TOTAL' ? ' · the total' : ''}
              </span>
            </div>
            <div className="end">{amount(b.amount, s.currency)}</div>
          </a>
        ))}
        {s.lines.map((line, i) => (
          <div key={i} className="r">
            <div className="t">
              <b>{line.label}</b>
            </div>
            <div className="end">{amount(line.amount, s.currency)}</div>
          </div>
        ))}
        <div className="sum">
          <span>Total</span>
          <span>{amount(s.total, s.currency)}</span>
        </div>
      </div>
      {s.subtotals.length > 0 && (
        <div className="card">
          <Facts facts={s.subtotals.map((t) => [TYPE_LABEL[t.type], amount(t.amount, s.currency)] as [string, ReactNode])} />
        </div>
      )}
      <div className="card">
        <Facts
          facts={[
            ['Sent', s.sentAt === null ? null : new Date(s.sentAt).toLocaleString('en-GB')],
            ['Paid', s.paidAt === null ? null : new Date(s.paidAt).toLocaleString('en-GB')],
            [
              'Public link',
              s.share === null ? null : (
                <a href={s.share.url} target="_blank" rel="noreferrer">
                  Open ↗
                </a>
              ),
            ],
            ['Message', s.message === null ? null : <span className="prose">{s.message}</span>],
          ]}
        />
        {s.message !== null && (
          <div className="opts">
            <button className="btn small" onClick={() => void navigator.clipboard.writeText(s.message ?? '').then(() => setNotice('Message copied.'))}>
              Copy the message
            </button>
          </div>
        )}
      </div>
      <div className="opts">
        {s.status === 'DRAFT' && (
          <>
            <button className="btn primary" onClick={() => setConfirming('sent')}>
              Mark sent
            </button>
            <button className="btn danger" onClick={() => setConfirming('delete')}>
              Delete the draft
            </button>
          </>
        )}
        {s.status === 'SENT' && (
          <button className="btn primary" disabled={busy} onClick={() => void apply(() => markStatementPaid(token, s.id), 'Marked paid.')}>
            Mark paid
          </button>
        )}
      </div>
      {confirming === 'sent' && (
        <div className="confirm" style={{ color: 'var(--text)' }}>
          The tenant is told {amount(s.total, s.currency)}: mark it sent with this total?
          <button className="btn primary" disabled={busy || s.total === null} onClick={() => void apply(() => markStatementSent(token, s.id, s.total ?? 0), 'Marked sent.')}>
            Mark sent
          </button>
          <button className="btn quiet" onClick={() => setConfirming(null)}>
            Not yet
          </button>
        </div>
      )}
      {confirming === 'delete' && (
        <div className="confirm">
          Delete this draft? Its bills wait for a statement again.
          <button
            className="btn danger"
            disabled={busy}
            onClick={() =>
              void run(() => deleteStatement(token, s.id)).then((result) => {
                if (succeeded(result)) navigate('/bills');
              })
            }
          >
            Delete
          </button>
          <button className="btn quiet" onClick={() => setConfirming(null)}>
            Keep
          </button>
        </div>
      )}
    </>
  );
}

const STATES: { value: BillState | null; label: string }[] = [
  { value: null, label: 'All' },
  { value: 'UNASSIGNED', label: 'Not assigned' },
  { value: 'UNREADABLE', label: 'Unreadable' },
];

function Bills({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [state, setState] = useState<BillState | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [page, setPage] = useState<Connection<Bill> | null>(null);
  const filter = { ...(state === null ? {} : { state }), ...(waiting ? { inStatement: false } : {}) };
  const key = JSON.stringify(filter);
  const reload = useCallback(() => run(async () => setPage(await listBills(token, JSON.parse(key) as Record<string, unknown>, null))), [run, token, key]);
  useEffect(() => void reload(), [reload]);
  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listBills(token, filter, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  return (
    <>
      <Chips label="State" value={state} choices={STATES} onChange={setState} />
      <div className="toolbar">
        <button className={`btn small${waiting ? ' primary' : ''}`} onClick={() => setWaiting(!waiting)}>
          {waiting ? 'Not in a statement ✕' : 'Not in a statement'}
        </button>
      </div>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {page !== null && (
        <div className="card list">
          <p className="muted empty">{page.totalCount} bills</p>
          {page.nodes.map((b) => (
            <a
              key={b.id}
              className="r link"
              href={`/bills?tab=bills&bill=${b.id}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/bills?tab=bills&bill=${encodeURIComponent(b.id)}`);
              }}
            >
              <div className="t">
                <b>{billTitle(b)}</b>
                <span>{[b.personal ? 'personal' : b.propertyName, period(b)].filter((p) => p !== null && p !== '').join(' · ')}</span>
              </div>
              <div className="end">
                {b.state !== 'PARSED' ? <Pill tone="bad">{b.state === 'UNASSIGNED' ? 'not assigned' : 'unreadable'}</Pill> : amount(b.amountToPay ?? b.total, b.currency)}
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

function BillSheet({ token, id, navigate, onClose, onSessionExpired }: PageProps & { id: string; onClose: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [bill, setBill] = useState<Bill | null | undefined>(undefined);
  const [action, setAction] = useState<'assign' | 'outside' | 'delete' | null>(null);
  const [note, setNote] = useState('');
  const [target, setTarget] = useState('');
  const { properties } = useProperties(token, run);
  useEffect(() => void run(async () => setBill(await getBill(token, id))), [run, token, id]);

  if (bill === undefined) return <Sheet title="Bill" onClose={onClose}>{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} />}</Sheet>;
  if (bill === null)
    return (
      <Sheet title="Bill" onClose={onClose}>
        <p className="muted">This bill is not in the hub.</p>
      </Sheet>
    );
  const b = bill;
  const apply = async (call: () => Promise<{ bill?: Bill | null; userErrors: { path: string[] | null; code: string; message: string }[] }>) => {
    const result = await run(call);
    if (succeeded(result)) {
      setAction(null);
      setBill((await run(() => getBill(token, b.id))) ?? b);
    }
  };
  const document = b.document;

  return (
    <Sheet title={billTitle(b)} onClose={onClose}>
      <Facts
        facts={[
          ['For', b.personal ? 'personal' : (b.propertyName ?? 'not assigned yet')],
          ['Provider', b.provider],
          ['Type', b.type === null ? null : TYPE_LABEL[b.type]],
          ['Period', period(b)],
          ['Issued', b.issuedOn],
          ['Due', b.dueOn],
          ['To pay', amount(b.amountToPay, b.currency)],
          ['Total', amount(b.total, b.currency)],
          ['Number', b.number],
          ['Came', b.origin === 'IMPORTED' ? 'imported' : b.origin === 'MANUAL' ? 'by hand' : 'recurring'],
          ['Problem', b.reason],
          ['Statement', b.statement === null ? null : `${b.statement.month}, ${STATUS_LABEL[b.statement.status].toLowerCase()}`],
          ['Handled outside', b.handledOutside === null ? null : b.handledOutside.note],
        ]}
      />
      <div className="opts">
        {document !== null && (
          <button className="btn" onClick={() => navigate(`/browse?path=${encodeURIComponent(directoryOf(document.path))}&file=${encodeURIComponent(document.fileId)}`)}>
            Open the document
          </button>
        )}
        {b.statement !== null && (
          <button className="btn" onClick={() => navigate(`/bills?statement=${encodeURIComponent(b.statement!.id)}`)}>
            Open the statement
          </button>
        )}
        {b.statement === null && (
          <>
            <button className="btn" onClick={() => setAction('assign')}>
              {b.state === 'UNASSIGNED' ? 'Assign' : 'Assign elsewhere'}
            </button>
            {b.handledOutside === null ? (
              <button className="btn" onClick={() => setAction('outside')}>
                Handled outside
              </button>
            ) : (
              <button className="btn" disabled={busy} onClick={() => void apply(() => unmarkHandledOutside(token, b.id))}>
                Not handled outside
              </button>
            )}
            <button className="btn danger" onClick={() => setAction('delete')}>
              Delete
            </button>
          </>
        )}
      </div>
      {action === 'assign' && (
        <div className="form">
          <label>
            Belongs to
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Personal (no property)</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn primary" disabled={busy} onClick={() => void apply(() => assignBill(token, b.id, target === '' ? null : target))}>
            Assign
          </button>
        </div>
      )}
      {action === 'outside' && (
        <div className="form">
          <label>
            How it was handled
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="paid by the tenant directly" />
          </label>
          <button className="btn primary" disabled={busy || note.trim() === ''} onClick={() => void apply(() => markHandledOutside(token, [b.id], note.trim()))}>
            Save
          </button>
        </div>
      )}
      {action === 'delete' && (
        <div className="confirm">
          Delete this bill?
          <button
            className="btn danger"
            disabled={busy}
            onClick={() =>
              void run(() => deleteBill(token, b.id)).then((result) => {
                if (succeeded(result)) onClose();
              })
            }
          >
            Delete
          </button>
          <button className="btn quiet" onClick={() => setAction(null)}>
            Keep
          </button>
        </div>
      )}
      <ErrorNote message={error} />
    </Sheet>
  );
}

function ManualBill({ token, navigate, onClose, onSessionExpired }: PageProps & { onClose: () => void }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const { properties } = useProperties(token, run);
  const month = monthOf(new Date());
  const [form, setForm] = useState({ propertyId: '', type: 'OTHER' as BillType, periodFrom: `${month}-01`, periodTo: monthEnd(month), amount: '', label: '', currency: 'HUF' });
  const set = (name: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value });
  return (
    <Sheet title="A bill by hand" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const result = await run(() =>
            addManualBill(token, {
              propertyId: form.propertyId === '' ? null : form.propertyId,
              personal: form.propertyId === '',
              type: form.type,
              periodFrom: form.periodFrom,
              periodTo: form.periodTo,
              amount: Number(form.amount.replace(/\s/g, '')),
              label: form.label.trim() === '' ? null : form.label.trim(),
              currency: form.currency.trim() || 'HUF',
            }),
          );
          if (succeeded(result) && result?.bill != null) navigate(`/bills?tab=bills&bill=${encodeURIComponent(result.bill.id)}`);
        }}
      >
        <label>
          What for
          <input value={form.label} onChange={set('label')} placeholder="window cleaning" />
        </label>
        <div className="two">
          <label>
            Belongs to
            <select value={form.propertyId} onChange={set('propertyId')}>
              <option value="">Personal</option>
              {properties
                .filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Type
            <select value={form.type} onChange={set('type')}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="two">
          <label>
            From
            <input type="date" value={form.periodFrom} onChange={set('periodFrom')} />
          </label>
          <label>
            To
            <input type="date" value={form.periodTo} onChange={set('periodTo')} />
          </label>
        </div>
        <div className="two">
          <label>
            Amount
            <input inputMode="numeric" required value={form.amount} onChange={set('amount')} />
          </label>
          <label>
            Currency
            <input value={form.currency} onChange={set('currency')} />
          </label>
        </div>
        <button className="btn primary" disabled={busy || form.amount.trim() === ''}>
          Add the bill
        </button>
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}

type Range = 'month' | 'year' | '12';
const RANGES: { value: Range; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: '12', label: 'Last 12 months' },
];
const GROUPINGS: { value: Grouping; label: string }[] = [
  { value: 'MONTH', label: 'By month' },
  { value: 'TYPE', label: 'By type' },
  { value: 'PROPERTY', label: 'By property' },
  { value: 'PROVIDER', label: 'By provider' },
];

/** The months (YYYY-MM, both included) a range of the Costs tab covers. */
function rangeOf(range: Range, now: Date): { from: string; to: string } {
  const month = monthOf(now);
  if (range === 'month') return { from: month, to: month };
  if (range === 'year') return { from: `${now.getFullYear()}-01`, to: `${now.getFullYear()}-12` };
  return { from: monthOf(now, -11), to: month };
}

function CostsView({ token, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [range, setRange] = useState<Range>('year');
  const [groupBy, setGroupBy] = useState<Grouping>('MONTH');
  const [costs, setCosts] = useState<Costs | null>(null);
  const reload = useCallback(() => {
    const { from, to } = rangeOf(range, new Date());
    return run(async () => setCosts(await getCosts(token, from, to, groupBy)));
  }, [run, token, range, groupBy]);
  useEffect(() => void reload(), [reload]);
  const total = (totals: { currency: string; amount: number }[]) => totals.map((t) => amount(t.amount, t.currency)).join(' + ') || '0';
  return (
    <>
      <Chips label="When" value={range} choices={RANGES} onChange={setRange} />
      <Chips label="Group" value={groupBy} choices={GROUPINGS} onChange={setGroupBy} />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {costs !== null && (
        <div className="card list">
          {costs.groups.length === 0 && <p className="muted empty">No costs in this time.</p>}
          {costs.groups.map((g) => (
            <div key={g.key} className="r">
              <div className="t">
                <b>{g.label}</b>
              </div>
              <div className="end">{total(g.totals)}</div>
            </div>
          ))}
          <div className="sum">
            <span>Together</span>
            <span>{total(costs.totals)}</span>
          </div>
          {(costs.notCounted > 0 || costs.unassigned > 0) && (
            <p className="muted empty">
              {costs.unassigned > 0 && `${costs.unassigned} bills not assigned yet. `}
              {costs.notCounted > 0 && `${costs.notCounted} bills without an amount are not counted.`}
            </p>
          )}
        </div>
      )}
    </>
  );
}

const FREQUENCY_LABEL: Record<Frequency, string> = { MONTHLY: 'monthly', QUARTERLY: 'quarterly', YEARLY: 'yearly' };

function Recurring({ token, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [recurring, setRecurring] = useState<RecurringCosts | null>(null);
  const [action, setAction] = useState<{ kind: 'change' | 'end'; id: string; label: string } | null>(null);
  const [value, setValue] = useState('');
  const [month, setMonth] = useState(monthOf(new Date(), 1));
  const [defining, setDefining] = useState(false);
  const { properties } = useProperties(token, run);
  const reload = useCallback(() => run(async () => setRecurring(await getRecurring(token, null))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const finish = async (result: { userErrors: { path: string[] | null; code: string; message: string }[] } | undefined) => {
    if (succeeded(result)) {
      setAction(null);
      setDefining(false);
      void reload();
    }
  };

  return (
    <>
      <div className="toolbar">
        <button className="btn" onClick={() => setDefining(true)}>
          New recurring cost
        </button>
      </div>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {recurring !== null && (
        <div className="card list">
          {recurring.costs.length === 0 && <p className="muted empty">No recurring costs.</p>}
          {recurring.costs.map((c) => (
            <div key={c.recurringBill.id} className="r">
              <div className="t">
                <b>{c.recurringBill.label}</b>
                <span>
                  {[c.recurringBill.personal ? 'personal' : c.propertyName, TYPE_LABEL[c.recurringBill.type], FREQUENCY_LABEL[c.recurringBill.frequency], c.recurringBill.lastMonth === null ? null : `until ${c.recurringBill.lastMonth}`]
                    .filter((p) => p !== null)
                    .join(' · ')}
                </span>
              </div>
              <div className="end">
                {amount(c.amount, c.recurringBill.currency)}
                <div className="opts" style={{ margin: '4px 0 0', justifyContent: 'flex-end' }}>
                  <button className="btn small" onClick={() => setAction({ kind: 'change', id: c.recurringBill.id, label: c.recurringBill.label })}>
                    Change
                  </button>
                  <button className="btn small" onClick={() => setAction({ kind: 'end', id: c.recurringBill.id, label: c.recurringBill.label })}>
                    End
                  </button>
                </div>
              </div>
            </div>
          ))}
          <div className="sum">
            <span>Per month</span>
            <span>{recurring.perMonth.map((t) => amount(t.amount, t.currency)).join(' + ') || '0'}</span>
          </div>
        </div>
      )}
      {action !== null && (
        <Sheet title={action.kind === 'change' ? `Change ${action.label}` : `End ${action.label}`} onClose={() => setAction(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => (action.kind === 'change' ? changeRecurringAmount(token, action.id, month, Number(value.replace(/\s/g, ''))) : endRecurring(token, action.id, month))).then(finish);
            }}
          >
            <label>
              {action.kind === 'change' ? 'From the month' : 'The last month'}
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </label>
            {action.kind === 'change' && (
              <label>
                New amount
                <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
              </label>
            )}
            <button className="btn primary" disabled={busy}>
              Save
            </button>
          </form>
          <ErrorNote message={error} />
        </Sheet>
      )}
      {defining && (
        <DefineRecurring
          properties={properties.filter((p) => !p.archived)}
          busy={busy}
          error={error}
          onClose={() => setDefining(false)}
          onDefine={(input) => run(() => defineRecurring(token, input)).then(finish)}
        />
      )}
    </>
  );
}

function DefineRecurring({ properties, busy, error, onClose, onDefine }: { properties: Property[]; busy: boolean; error: string | null; onClose: () => void; onDefine: (input: Record<string, unknown>) => Promise<void> }) {
  const [form, setForm] = useState({ label: '', propertyId: '', type: 'SUBSCRIPTION' as BillType, amount: '', firstMonth: monthOf(new Date()), frequency: 'MONTHLY' as Frequency, currency: 'HUF' });
  const set = (name: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value });
  return (
    <Sheet title="New recurring cost" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void onDefine({
            label: form.label.trim(),
            propertyId: form.propertyId === '' ? null : form.propertyId,
            personal: form.propertyId === '',
            type: form.type,
            amount: Number(form.amount.replace(/\s/g, '')),
            firstMonth: form.firstMonth,
            frequency: form.frequency,
            currency: form.currency.trim() || 'HUF',
          });
        }}
      >
        <label>
          What
          <input required value={form.label} onChange={set('label')} />
        </label>
        <div className="two">
          <label>
            Belongs to
            <select value={form.propertyId} onChange={set('propertyId')}>
              <option value="">Personal</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Type
            <select value={form.type} onChange={set('type')}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="two">
          <label>
            Amount
            <input inputMode="numeric" required value={form.amount} onChange={set('amount')} />
          </label>
          <label>
            How often
            <select value={form.frequency} onChange={set('frequency')}>
              {(Object.keys(FREQUENCY_LABEL) as Frequency[]).map((f) => (
                <option key={f} value={f}>
                  {FREQUENCY_LABEL[f]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          First month
          <input type="month" value={form.firstMonth} onChange={set('firstMonth')} />
        </label>
        <button className="btn primary" disabled={busy || form.label.trim() === '' || form.amount.trim() === ''}>
          Add
        </button>
      </form>
      <ErrorNote message={error} />
    </Sheet>
  );
}

function Properties({ token, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const { properties, reload } = useProperties(token, run);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', postcode: '', city: '', street: '', number: '', floorDoor: '' });
  const set = (name: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value });
  return (
    <>
      <div className="toolbar">
        <button className="btn" onClick={() => setAdding(true)}>
          New property
        </button>
      </div>
      <ErrorNote message={error} onRetry={() => void reload()} />
      <div className="card list">
        {properties.length === 0 && <p className="muted empty">No properties.</p>}
        {properties.map((p) => (
          <div key={p.id} className="r">
            <div className="t">
              <b>{p.name}</b>
              <span>{p.address.text}</span>
            </div>
            {p.archived && (
              <div className="end">
                <Pill tone="plain">archived</Pill>
              </div>
            )}
          </div>
        ))}
      </div>
      {adding && (
        <Sheet title="New property" onClose={() => setAdding(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const { name, floorDoor, ...address } = form;
              const result = await run(() => createProperty(token, { name: name.trim(), address: { ...address, floorDoor: floorDoor.trim() === '' ? null : floorDoor.trim() } }));
              if (succeeded(result)) {
                setAdding(false);
                void reload();
              }
            }}
          >
            <label>
              Name
              <input required value={form.name} onChange={set('name')} />
            </label>
            <div className="two">
              <label>
                Postcode
                <input required value={form.postcode} onChange={set('postcode')} />
              </label>
              <label>
                City
                <input required value={form.city} onChange={set('city')} />
              </label>
            </div>
            <div className="two">
              <label>
                Street
                <input required value={form.street} onChange={set('street')} />
              </label>
              <label>
                Number
                <input required value={form.number} onChange={set('number')} />
              </label>
            </div>
            <label>
              Floor and door
              <input value={form.floorDoor} onChange={set('floorDoor')} />
            </label>
            <button className="btn primary" disabled={busy}>
              Add
            </button>
          </form>
          <ErrorNote message={error} />
        </Sheet>
      )}
    </>
  );
}
