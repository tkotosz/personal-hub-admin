import { useAvailable } from '../available.ts';
import { SERVICES, type Service } from '../services.ts';
import { PageHead, ServiceIcon } from '../ui/parts.tsx';

/** Apps: every service, opening its pages in this app; Search has its own tab. */
export function AppsPage({ navigate }: { navigate: (to: string) => void }) {
  const available = useAvailable();
  const running = (s: Service) => available.queries.has(s.field);
  return (
    <>
      <PageHead title="Apps" sub="Every service's pages." />
      <div className="apps">
        {SERVICES.filter((s) => s.id !== 'search').map((s) => (
          <a
            key={s.id}
            href={s.path}
            className={running(s) ? undefined : 'off'}
            onClick={(e) => {
              e.preventDefault();
              navigate(s.path);
            }}
          >
            <ServiceIcon id={s.id} />
            <b>{s.name}</b>
            {!running(s) && <span className="muted">not running</span>}
          </a>
        ))}
      </div>
    </>
  );
}
