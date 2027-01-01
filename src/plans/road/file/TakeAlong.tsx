import { useState } from 'react';
import { today } from '@tkotosz/adventure-kit/words';
import { ErrorNote } from '../../../ui/parts.tsx';
import type { TripPlan } from '../../api.ts';
import { fileName, takeAlongFile } from './makeFile.ts';

/** Its script, built with the app (`vite.take-along.ts`). */
const SCRIPT = '/take-along.js';

async function loadScript(): Promise<string> {
  const answer = await fetch(SCRIPT);
  // an address the server does not know gives the app's page
  if (!answer.ok || !/javascript/.test(answer.headers.get('content-type') ?? '')) throw new Error('The file could not be made: the app has to be loaded again.');
  return answer.text();
}

/** Saves the plan as one file that opens without a network: all its days, the pictures and the page for the road. */
export function TakeAlong({ plan, className = 'btn' }: { plan: TripPlan; className?: string }) {
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    setIsBusy(true);
    setProblem(null);
    try {
      const address = URL.createObjectURL(new Blob([takeAlongFile(plan, await loadScript(), today())], { type: 'text/html' }));
      const link = document.createElement('a');
      link.href = address;
      link.download = fileName(plan.trip.name);
      link.click();
      // the browser may still be reading it
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };
  return (
    <>
      <button type="button" className={className} disabled={isBusy} onClick={() => void save()}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14" />
        </svg>
        Take it along
      </button>
      <ErrorNote message={problem} />
    </>
  );
}
