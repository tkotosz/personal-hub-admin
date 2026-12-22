import { useCallback, useEffect, useState } from 'react';
import { SessionExpired } from '../api.ts';
import { ErrorNote, Pill, ServiceIcon, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { loadPastProblems, loadStates, PAST_DAYS, type ServiceProblem } from './api.ts';
import { moment, signOf } from './events.ts';
import { lasted, lineOf, type Known } from './states.ts';

type Props = { token: string; onSessionExpired: () => void };

/** How the services are, in one line; a tap opens what is wrong, and what was. `asked` changes: ask again. */
export function Services({ token, asked, onSessionExpired }: Props & { asked: number }) {
  // undefined: not answered yet; null: could not be asked
  const [states, setStates] = useState<Known | undefined>(undefined);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    loadStates(token).then(
      (loaded) => current && setStates(loaded),
      (e: unknown) => {
        if (e instanceof SessionExpired) onSessionExpired();
        else if (current) setStates(null);
      },
    );
    return () => {
      current = false;
    };
  }, [token, asked, onSessionExpired]);

  const line = states === undefined ? { tone: 'plain' as const, title: 'The services', sub: 'Asking how they are…' } : lineOf(states);
  return (
    <>
      <button className="card services" disabled={states === undefined} onClick={() => setOpen(true)}>
        <span className={`dot ${line.tone}`} aria-hidden="true" />
        <span className="t">
          <b>{line.title}</b>
          <span>{line.sub}</span>
        </span>
      </button>
      {open && states !== undefined && <Opened states={states} token={token} onClose={() => setOpen(false)} onSessionExpired={onSessionExpired} />}
    </>
  );
}

function Opened({ states, token, onClose, onSessionExpired }: Props & { states: Known; onClose: () => void }) {
  const { error, run } = useApi(onSessionExpired);
  const [past, setPast] = useState<ServiceProblem[] | null>(null);
  const load = useCallback(() => run(async () => setPast(await loadPastProblems(token))), [run, token]);
  useEffect(() => void load(), [load]);

  // what fails before what needs the owner
  const problems = (states?.services.flatMap((s) => s.problems) ?? []).sort((a, b) => Number(b.health === 'FAILING') - Number(a.health === 'FAILING'));
  const well = states?.services.filter((s) => s.health === 'OK').map((s) => s.service) ?? [];
  const unknown = states?.services.filter((s) => s.health === 'UNKNOWN').map((s) => s.service) ?? [];
  return (
    <Sheet title="The services" onClose={onClose}>
      <h3>Now</h3>
      {problems.length === 0 && <p className="muted">{lineOf(states).title}.</p>}
      <Problems label="Problems now" problems={problems} />
      {well.length > 0 && problems.length > 0 && <p className="muted">All right: {well.join(', ')}.</p>}
      {unknown.length > 0 && <p className="muted">Not known: {unknown.join(', ')}.</p>}
      <h3>Over, last {PAST_DAYS} days</h3>
      <ErrorNote message={error} onRetry={() => void load()} />
      {past?.length === 0 && <p className="muted">Nothing went wrong.</p>}
      <Problems label="Past problems" problems={past ?? []} />
    </Sheet>
  );
}

function Problems({ label, problems }: { label: string; problems: ServiceProblem[] }) {
  if (problems.length === 0) return null;
  return (
    <ul className="chain list" aria-label={label}>
      {problems.map((problem) => (
        <li key={problem.id} className="r problem">
          <Sign service={problem.service} />
          <div className="t">
            <b>
              {problem.service} · {problem.title}
            </b>
            <span>{problem.endedAt === null ? `since ${moment(problem.since)}` : `${moment(problem.since)}, for ${lasted(problem.since, problem.endedAt)}`}</span>
            {/* over: what to do about it is no longer of use */}
            {problem.endedAt === null && <p>{problem.detail.split('`').map((part, i) => (i % 2 === 0 ? part : <code key={i}>{part}</code>))}</p>}
          </div>
          {problem.endedAt === null && <div className="end">{problem.health === 'FAILING' ? <Pill tone="bad">Fails</Pill> : <Pill tone="warn">Needs you</Pill>}</div>}
        </li>
      ))}
    </ul>
  );
}

function Sign({ service }: { service: string }) {
  const sign = signOf(service);
  if (sign !== null) return <ServiceIcon id={sign} />;
  return (
    <span className="ic" aria-hidden="true">
      •
    </span>
  );
}
