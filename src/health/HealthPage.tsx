import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Chips, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { getStatus, syncHealth, type HealthStatus } from './api.ts';
import { PartView } from './Part.tsx';
import { PARTS } from './parts.tsx';

const CHOICES = [
  { value: '/weight', label: 'Weight' },
  { value: '/sleep', label: 'Sleep' },
  { value: '/heart', label: 'Heart' },
];

export const isHealthPath = (path: string): boolean => CHOICES.some(({ value }) => value === path);

/**
 * Health: weight, sleep and heart rate, each at an address of its own. They come from Garmin by
 * themselves; "Sync now" asks for all of them at once.
 */
export function HealthPage(props: PageProps) {
  const { token, path, navigate, onSessionExpired } = props;
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [reads, setReads] = useState(0);

  const reload = useCallback(() => run(async () => setStatus(await getStatus(token))), [run, token]);
  useEffect(() => void reload(), [reload]);

  // The worker takes a sync asked for within seconds: look until it is done, then show what came.
  const waiting = status?.syncAsked ?? false;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void reload(), 5000);
    return () => {
      clearInterval(timer);
      setReads((n) => n + 1);
    };
  }, [waiting, reload]);

  const sync = async () => {
    const answer = await run(() => syncHealth(token, false));
    if (succeeded(answer) && answer?.status) setStatus(answer.status);
  };

  const shown = { ...props, status, reads };
  return (
    <>
      <PageHead title="Health" sub={status?.lastSuccessAt ? `Read from Garmin ${when(status.lastSuccessAt)}` : 'From Garmin'}>
        <button className="btn" disabled={busy || waiting || status === null} onClick={() => void sync()}>
          {waiting ? 'Syncing…' : 'Sync now'}
        </button>
      </PageHead>
      <Chips label="Part" value={path} choices={CHOICES} onChange={navigate} />
      <ErrorNote message={error} onRetry={() => void reload()} />
      {status?.problem && (
        <p className="card status-line" role="status">
          <span>
            <b className="bad">{status.problem.message}.</b> {status.problem.whatToDo}
          </span>
        </p>
      )}
      {path === '/weight' && <PartView key={path} part={PARTS.weight} {...shown} />}
      {path === '/sleep' && <PartView key={path} part={PARTS.sleep} {...shown} />}
      {path === '/heart' && <PartView key={path} part={PARTS.heart} {...shown} />}
    </>
  );
}
