import { today } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import type { Connection } from '../inventory/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { addOrder, closedOrders, pendingOrders, type OrderSummary, type Pending } from './api.ts';
import { OrderForm } from './OrderForm.tsx';
import { OrderView } from './OrderView.tsx';
import { contents, formOf, orderInput, orderPath, productsOf, standing, underShop } from './orders.ts';

/**
 * What was ordered online and is waited for, read from the mails about it: the open ones (`/orders`), the closed ones
 * (`?show=earlier`), one of them (`/orders/<id>`, where the notifications lead), and one by hand (`?new`).
 */
export function OrdersPage(props: PageProps) {
  const { path, search, navigate } = props;
  if (path.startsWith('/orders/')) return <OrderView key={path} {...props} id={decodeURIComponent(path.slice('/orders/'.length))} />;
  const earlier = search.get('show') === 'earlier';
  return (
    <>
      <PageHead title="Orders" sub="What is on its way, from the mails about it">
        <button className="btn primary" onClick={() => navigate('/orders?new')}>
          Add
        </button>
      </PageHead>
      <Chips
        label="Show"
        value={earlier ? 'earlier' : 'open'}
        choices={[
          { value: 'open', label: 'Open' },
          { value: 'earlier', label: 'Earlier' },
        ]}
        onChange={(show) => navigate(show === 'open' ? '/orders' : '/orders?show=earlier')}
      />
      {earlier ? <Earlier {...props} /> : <Open {...props} />}
      {search.has('new') && <NewOrder {...props} />}
    </>
  );
}

function OrderRow({ order, navigate, closed = false }: { order: OrderSummary; navigate: (to: string) => void; closed?: boolean }) {
  const { text, tone } = standing(order, today());
  return (
    <a
      className="r link"
      href={orderPath(order.id)}
      onClick={(e) => {
        e.preventDefault();
        navigate(orderPath(order.id));
      }}
    >
      <div className="t">
        <b>{order.shop}</b>
        <span>{closed ? `${contents(order)} · ${order.orderedOn}` : underShop(order)}</span>
      </div>
      <div className="end">
        {order.needsLook && !closed && <Pill tone="warn">look at it</Pill>} <Pill tone={tone}>{text}</Pill>
      </div>
    </a>
  );
}

function Open({ token, navigate, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [pending, setPending] = useState<Pending | null>(null);
  const reload = useCallback(() => run(async () => setPending(await pendingOrders(token))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const list = (label: string, orders: OrderSummary[]) =>
    orders.length > 0 && (
      <section aria-label={label}>
        <h2>{label}</h2>
        <div className="card list">
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} navigate={navigate} />
          ))}
        </div>
      </section>
    );
  return (
    <>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {pending === null && error === null && <p className="muted">Loading…</p>}
      {pending !== null && (
        <>
          {pending.mailsWaiting > 0 && <p className="muted">{waitingMails(pending.mailsWaiting)}</p>}
          {pending.orders.length === 0 && <p className="page-note">Nothing is on its way.</p>}
          {list('To put away', pending.orders.filter((o) => o.status === 'ARRIVED'))}
          {list('On the way', pending.orders.filter((o) => o.status !== 'ARRIVED'))}
        </>
      )}
    </>
  );
}

const waitingMails = (n: number) => `${n} ${n === 1 ? 'mail is' : 'mails are'} still to be read: more may come of ${n === 1 ? 'it' : 'them'}.`;

function Earlier({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [page, setPage] = useState<Connection<OrderSummary> | null>(null);
  const reload = useCallback(() => run(async () => setPage(await closedOrders(token, null))), [run, token]);
  useEffect(() => void reload(), [reload]);
  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await closedOrders(token, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });
  return (
    <>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {page === null && error === null && <p className="muted">Loading…</p>}
      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">No earlier orders.</p>}
          {page.nodes.map((order) => (
            <OrderRow key={order.id} order={order} navigate={navigate} closed />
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

function NewOrder({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  return (
    <Sheet title="New order" onClose={() => navigate('/orders')}>
      <OrderForm
        first={formOf(null, today())}
        withProducts
        busy={busy}
        action="Add"
        onSave={async (form) => {
          const result = await run(() => addOrder(token, { ...orderInput(form), products: productsOf(form) }));
          if (succeeded(result) && result?.order != null) navigate(orderPath(result.order.id));
        }}
      />
      <ErrorNote message={error} />
    </Sheet>
  );
}
