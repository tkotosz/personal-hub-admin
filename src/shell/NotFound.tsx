import { PageHead } from '../ui/parts.tsx';

/** An address with no page in this app. */
export function NotFound({ navigate }: { navigate: (to: string) => void }) {
  return (
    <>
      <PageHead title="Not found" />
      <p className="muted">
        There is no page at this address.{' '}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
        >
          Go to Home
        </a>
      </p>
    </>
  );
}
