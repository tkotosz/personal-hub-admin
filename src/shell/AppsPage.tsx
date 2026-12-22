import { useAvailable } from '../available.ts';
import { APPS } from '../services.ts';
import { PageHead, ServiceIcon } from '../ui/parts.tsx';

/** Apps: every page of this app, so each is reached without a widget or a link; Search has its own tab. */
export function AppsPage({ navigate }: { navigate: (to: string) => void }) {
  const available = useAvailable();
  return (
    <>
      <PageHead title="Apps" sub="Every page of the hub." />
      <div className="apps">
        {APPS.map((p) => (
          <a
            key={p.path}
            href={p.path}
            className={available.queries.has(p.field) ? undefined : 'off'}
            onClick={(e) => {
              e.preventDefault();
              navigate(p.path);
            }}
          >
            <ServiceIcon id={p.service} sign={p.sign} />
            <b>{p.name}</b>
            {!available.queries.has(p.field) && <span className="muted">not running</span>}
          </a>
        ))}
      </div>
    </>
  );
}
