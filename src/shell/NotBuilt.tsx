import type { Service } from '../services.ts';
import { PageHead, ServiceIcon } from '../ui/parts.tsx';

/** An address with no page in this app (yet): a service whose pages come in a later phase, or none. */
export function NotBuilt({ service, navigate }: { service: Service | null; navigate: (to: string) => void }) {
  const home = (
    <a
      href="/"
      onClick={(e) => {
        e.preventDefault();
        navigate('/');
      }}
    >
      Go to Home
    </a>
  );
  if (service === null) {
    return (
      <>
        <PageHead title="Not found" />
        <p className="muted">There is no page at this address. {home}</p>
      </>
    );
  }
  return (
    <>
      <PageHead
        title={
          <>
            <ServiceIcon id={service.id} /> {service.name}
          </>
        }
      />
      <p className="page-note">This app has no {service.name} pages yet: they come in a later phase. The current admin app has them. {home}</p>
    </>
  );
}
