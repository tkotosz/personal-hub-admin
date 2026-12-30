import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { listCategories, money } from '../inventory/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { today } from '../ui/days.ts';
import { when } from '../ui/format.ts';
import { Link } from '../ui/Link.tsx';
import { Back, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { closeOrder, getOrder, markArrived, mergeOrder, putAway, reopenOrder, updateOrder, type Order, type OrderPayload, type Parcel } from './api.ts';
import { OrderForm } from './OrderForm.tsx';
import { contents, dayText, formOf, MAIL_KIND, orderInput, orderPath, PARCEL_STATUS, standing, trackingLink } from './orders.ts';
import { PutAway } from './PutAway.tsx';

/** An order: where its parcels are, what is in it, the mails that told of it, and what the owner says about it. */
export function OrderView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [doing, setDoing] = useState<'put-away' | 'change' | 'canceled' | 'never-came' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const reload = useCallback(() => run(async () => setOrder(await getOrder(token, id))), [run, token, id]);
  useEffect(() => void reload(), [reload]);
  // Only suggestions: without them a category is typed.
  useEffect(() => {
    if (doing === 'put-away') void listCategories(token).then((all) => setCategories(all.map((c) => c.name)), () => undefined);
  }, [doing, token]);

  const back = <Back to="/orders" label="Orders" navigate={navigate} />;
  if (order === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (order === null) return <>{back}<p className="muted">There is no such order.</p></>;

  const apply = async (call: () => Promise<OrderPayload>, message: string | null, next: typeof doing = null) => {
    setNotice(null);
    const result = await run(call);
    if (!succeeded(result) || result?.order == null) return;
    if (result.order.id !== order.id) {
      // Merged: this address leads nowhere from now on, the order's takes its place.
      history.replaceState(history.state, '', orderPath(result.order.id));
      dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    setOrder(result.order);
    setNotice(message);
    setDoing(next);
  };

  const day = today();
  const isOpen = order.closedAt === null;
  const { text, tone } = standing(order, day);
  const parcelsFirst = [...order.parcels].sort((a, b) => Number(b.status === 'READY_TO_PICK_UP') - Number(a.status === 'READY_TO_PICK_UP'));
  const facts: [string, ReactNode][] = [
    ['Total', money(order.total)],
    ['Order number', order.orderNumber],
    ['Should come', order.dueOn === null || !isOpen ? null : dayText(order.dueOn, day)],
    ['Arrived', order.arrivedOn === null ? null : dayText(order.arrivedOn, day)],
    ['Closed', order.closedAt === null ? null : when(order.closedAt)],
    [
      'Purchase',
      order.purchase === null ? null : (
        <Link className="" to={`/inventory?purchase=${encodeURIComponent(order.purchase.id)}`} navigate={navigate}>
          Open it in the inventory
        </Link>
      ),
    ],
  ];
  return (
    <>
      {back}
      <PageHead title={order.shop} sub={`${order.isStray ? 'first heard of' : 'ordered'} ${dayText(order.orderedOn, day)}`}>
        {isOpen && order.status !== 'ARRIVED' && (
          <button className="btn primary" disabled={busy} onClick={() => void apply(() => markArrived(token, id), null, 'put-away')}>
            Arrived
          </button>
        )}
        {isOpen && order.status === 'ARRIVED' && (
          <button className="btn primary" onClick={() => setDoing('put-away')}>
            Put away
          </button>
        )}
      </PageHead>
      {doing === null && <ErrorNote message={error} />}
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      <p className="status-line">
        <Pill tone={tone}>{text}</Pill>
        {isOpen && order.needsLook && <span className="warn">Its mails could not be read, or do not add up. Look at them, then correct it with Change.</span>}
      </p>

      {isOpen && order.isStray && (
        <Section title="Which order is it?">
          <p className="muted empty">{order.mayBelongTo.length === 0 ? 'Only the courier wrote about this parcel, and no open order is of this shop.' : 'Only the courier wrote about this parcel. Pick the order it belongs to:'}</p>
          {order.mayBelongTo.map((other) => (
            <button key={other.id} className="r link" disabled={busy} onClick={() => void apply(() => mergeOrder(token, id, other.id), null)}>
              <div className="t">
                <b>{other.shop}</b>
                <span>{contents(other)}</span>
              </div>
              <div className="end">{dayText(other.orderedOn, day)}</div>
            </button>
          ))}
        </Section>
      )}

      {parcelsFirst.map((parcel, i) => (
        <ParcelCard key={parcel.number ?? i} parcel={parcel} today={day} />
      ))}

      <Section title="Contents">
        {order.products.length === 0 && <p className="muted empty">The mails did not say.</p>}
        {order.products.map((p) => (
          <div key={p.line} className="r">
            <div className="t wrap">
              <b>
                {p.name}
                {p.quantity > 1 && ` ×${p.quantity}`}
              </b>
              {p.putAway && <span>in the inventory</span>}
            </div>
            <div className="end">{money(p.price)}</div>
          </div>
        ))}
      </Section>

      {facts.some(([, value]) => value !== null && value !== '') && (
        <div className="card">
          <Facts facts={facts} />
        </div>
      )}

      <Section title="Mails">
        {order.mails.length === 0 && <p className="muted empty">Added by hand, no mail told of it.</p>}
        {order.mails.map((mail) => (
          <Link key={mail.messageId} className="r link" to={`/mail?message=${encodeURIComponent(mail.messageId)}`} navigate={navigate}>
            <div className="t">
              <b>{mail.subject}</b>
              <span>
                {mail.sender} · {MAIL_KIND[mail.kind]}
              </span>
            </div>
            <div className="end">{when(mail.receivedAt)}</div>
          </Link>
        ))}
      </Section>

      <div className="opts">
        {isOpen && (
          <>
            <button className="btn" onClick={() => setDoing('change')}>
              Change
            </button>
            <button className="btn" onClick={() => setDoing('canceled')}>
              Canceled
            </button>
            <button className="btn" onClick={() => setDoing('never-came')}>
              Never came
            </button>
          </>
        )}
        {!isOpen && order.purchase === null && (
          <button className="btn" disabled={busy} onClick={() => void apply(() => reopenOrder(token, id), 'Open again.')}>
            Open it again
          </button>
        )}
      </div>
      {(doing === 'canceled' || doing === 'never-came') && (
        <div className="confirm">
          {doing === 'canceled' ? 'Close it as canceled?' : 'Close it as one that never came?'}
          <button className="btn danger" disabled={busy} onClick={() => void apply(() => closeOrder(token, id, doing === 'canceled' ? 'CANCELED' : 'NEVER_CAME'), 'Closed.')}>
            Close it
          </button>
          <button className="btn quiet" onClick={() => setDoing(null)}>
            Keep waiting
          </button>
          <ErrorNote message={error} />
        </div>
      )}

      {doing === 'put-away' && (
        <Sheet title={`Put away: ${order.shop}`} onClose={() => setDoing(null)}>
          <PutAway
            order={order}
            categories={categories}
            busy={busy}
            onPutAway={(items, restToCome) => void apply(() => putAway(token, { orderId: id, items, restToCome }), restToCome ? 'The rest is waited for.' : items.length === 0 ? 'Closed.' : 'Put away.')}
          />
          <ErrorNote message={error} />
        </Sheet>
      )}
      {doing === 'change' && (
        <Sheet title={`Change: ${order.shop}`} onClose={() => setDoing(null)}>
          <OrderForm first={formOf(order, day)} busy={busy} action="Save" onSave={(form) => void apply(() => updateOrder(token, id, orderInput(form)), 'Saved.')} />
          <ErrorNote message={error} />
        </Sheet>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      <div className="card list">{children}</div>
    </section>
  );
}

/** Where a parcel is: at the locker its opening code comes first, large enough to read standing there. */
function ParcelCard({ parcel, today: day }: { parcel: Parcel; today: string }) {
  const { status, number, courier, pickupPlace, pickupCode, pickupLastDay, expectedOn, deliveredOn, toldAt } = parcel;
  const link = trackingLink(parcel);
  const ready = status === 'READY_TO_PICK_UP';
  return (
    <section className="card parcel" aria-label="Parcel">
      {ready && pickupCode !== null && (
        <p className="pickup-code">
          <span className="muted">Code</span> <b>{pickupCode}</b>
        </p>
      )}
      <Facts
        facts={[
          ['Parcel', `${PARCEL_STATUS[status]}, told ${when(toldAt)}`],
          ['Where', pickupPlace],
          ['Pick up by', ready && pickupLastDay !== null ? dayText(pickupLastDay, day) : null],
          ['Should come', status !== 'DELIVERED' && !ready && expectedOn !== null ? dayText(expectedOn, day) : null],
          ['Delivered', deliveredOn === null ? null : dayText(deliveredOn, day)],
          ['Courier', courier],
          ['Number', number],
          [
            'Tracking',
            link === null ? null : (
              <a href={link} target="_blank" rel="noopener noreferrer">
                Open at the courier ↗
              </a>
            ),
          ],
        ]}
      />
    </section>
  );
}
