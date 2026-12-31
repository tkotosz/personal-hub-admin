import { count } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { Barcode } from './Barcode.tsx';
import { couponId, couponPath, loadCoupon, loadCoupons, markCouponUsed, openCoupons, standing, validDays, type Coupon, type ListedCoupon } from './coupons.ts';

/** Coupons: the open ones (`/coupons`), and one with its barcode for the till (`/coupons/<id>`). */
export default function CouponPages(props: PageProps) {
  if (props.path.startsWith('/coupons/')) return <CouponView key={props.path} {...props} id={couponId(props.path)} />;
  return <Coupons {...props} />;
}

function Coupons({ token, navigate, onSessionExpired }: PageProps) {
  const { error, run } = useApi(onSessionExpired);
  const [all, setAll] = useState<ListedCoupon[] | null>(null);
  const reload = useCallback(() => run(async () => setAll(await loadCoupons(token, new Date()))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const now = new Date();
  const { valid, later } = openCoupons(all ?? [], now);
  const list = (label: string, empty: string, coupons: ListedCoupon[]) => (
    <>
      <h2>{label}</h2>
      <div className="card list" aria-label={label}>
        {coupons.length === 0 && <p className="muted empty">{empty}</p>}
        {coupons.map((c) => {
          const { text, tone } = standing(c, now);
          return (
            <a
              key={c.id}
              className="r link"
              href={couponPath(c.id)}
              onClick={(e) => {
                e.preventDefault();
                navigate(couponPath(c.id));
              }}
            >
              <div className="t">
                <b>{c.title}</b>
                <span>{validDays(c)}</span>
              </div>
              <div className="end">
                <Pill tone={tone}>{text}</Pill>
              </div>
            </a>
          );
        })}
      </div>
    </>
  );

  return (
    <>
      <PageHead title="Coupons" sub="Send your agent a photo of one to keep it here." />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {all === null && error === null && <p className="muted">Loading…</p>}
      {all !== null && (
        <>
          {list('Valid now', 'No coupon is valid now.', valid)}
          {later.length > 0 && list('Later', '', later)}
        </>
      )}
    </>
  );
}

function CouponView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [coupon, setCoupon] = useState<Coupon | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [full, setFull] = useState(false);
  const reload = useCallback(() => run(async () => setCoupon(await loadCoupon(token, id))), [run, token, id]);
  useEffect(() => void reload(), [reload]);

  const back = <Back to="/coupons" label="Coupons" navigate={navigate} />;
  if (coupon === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (coupon === null) return <>{back}<p className="muted">There is no such coupon.</p></>;

  const { barcode, barcode_format: format, minimum_spend: minimum, paper_only: paperOnly, used_on: usedOn } = coupon.properties;
  const now = new Date();
  const { text, tone } = standing(coupon, now);
  const use = async () => {
    const result = await run(() => markCouponUsed(token, id, new Date()));
    setAsking(false);
    if (succeeded(result)) await reload();
  };

  return (
    <>
      {back}
      <PageHead title={coupon.title} sub={validDays(coupon)}>
        {usedOn === undefined && (
          <button className="btn primary" disabled={busy} onClick={() => setAsking(true)}>
            Used
          </button>
        )}
      </PageHead>
      <ErrorNote message={error} />
      <p className="status-line">
        <Pill tone={tone}>{text}</Pill>
        {usedOn === undefined && paperOnly !== false && (
          <span className="warn">{paperOnly ? 'Take the paper: copies are not accepted.' : 'Take the paper too: not tried from the phone yet.'}</span>
        )}
      </p>
      {barcode !== undefined && format !== undefined && (
        <button className="barcode-card" onClick={() => setFull(true)} aria-label="Show the barcode full screen">
          <Barcode text={barcode} format={format} />
        </button>
      )}
      <div className="card">
        <Facts
          facts={[
            ['Store', coupon.links.find((l) => l.type === 'WITH' && l.other.kind === 'PLACE')?.other.title],
            ['Minimum spend', minimum === undefined ? null : `${count(minimum)} Ft`],
            ['Valid', validDays(coupon)],
          ]}
        />
      </div>
      {coupon.notes.length > 0 && (
        <>
          <h2>Conditions</h2>
          {coupon.notes.map((n) => (
            <p key={n.id} className="card prose">
              {n.text}
            </p>
          ))}
        </>
      )}
      {asking && (
        <Sheet title="Used it?" onClose={() => setAsking(false)}>
          <p>Its alerts stop and it leaves the lists. The coupon itself stays in the brain.</p>
          <button className="btn primary" disabled={busy} onClick={() => void use()}>
            Yes, used
          </button>
        </Sheet>
      )}
      {full && barcode !== undefined && format !== undefined && <FullScreen text={barcode} format={format} onClose={() => setFull(false)} />}
    </>
  );
}

/** The barcode alone on a white screen, for the till; a tap anywhere closes it. */
function FullScreen({ text, format, onClose }: { text: string; format: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="barcode-full" role="dialog" aria-label="Barcode" onClick={onClose}>
      <Barcode text={text} format={format} />
      <button className="btn">Close</button>
    </div>
  );
}
