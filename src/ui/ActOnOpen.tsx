import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SessionExpired, type UserError } from '../api.ts';
import { ErrorNote } from './parts.tsx';

/** A link inside the app: followed without loading the page again. */
export function InnerLink({ to, navigate, className, children }: { to: string; navigate: (to: string) => void; className?: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={to}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

export type Outcome<T> = { state: 'working' } | { state: 'ok'; value: T } | { state: 'refused' | 'failed' | 'invalid'; message: string };

/**
 * For the pages a notification's buttons open: runs `act` once when the page opens. React's
 * StrictMode runs an effect twice in development: the mutation must not, so the first run is
 * remembered. `problem`: why the link cannot act at all.
 */
export function useOnce<T>(
  onSessionExpired: () => void,
  act: (() => Promise<{ value: T | null; userErrors: UserError[] }>) | null,
  problem: string | null,
  refusal: (errors: UserError[]) => string,
): Outcome<T> {
  const started = useRef(false);
  const [outcome, setOutcome] = useState<Outcome<T>>(problem !== null ? { state: 'invalid', message: problem } : { state: 'working' });
  useEffect(() => {
    if (started.current || act === null) return;
    started.current = true;
    act().then(
      ({ value, userErrors }) => setOutcome(userErrors.length > 0 || value === null ? { state: 'refused', message: refusal(userErrors) } : { state: 'ok', value }),
      (e: unknown) => {
        if (e instanceof SessionExpired) onSessionExpired();
        else setOutcome({ state: 'failed', message: e instanceof Error ? e.message : String(e) });
      },
    );
  });
  return outcome;
}

/** What such a page says, with the way to the thing's own page (`to`) under it. `what`: the thing, in a word. */
export function OutcomeView<T>({ outcome, what, to, open, navigate, children }: { outcome: Outcome<T>; what: string; to: string; open?: string; navigate: (to: string) => void; children: (value: T) => ReactNode }) {
  return (
    <>
      {outcome.state === 'working' && <p className="muted">Working…</p>}
      {outcome.state === 'ok' && children(outcome.value)}
      {(outcome.state === 'refused' || outcome.state === 'invalid') && (
        <p className="error" role="alert">
          {outcome.message}
        </p>
      )}
      {outcome.state === 'failed' && <ErrorNote message={`Could not reach the ${what}: ${outcome.message}`} />}
      {outcome.state !== 'working' && (
        <p>
          <InnerLink to={to} navigate={navigate}>
            {open ?? `Open the ${what}`}
          </InnerLink>
        </p>
      )}
    </>
  );
}
