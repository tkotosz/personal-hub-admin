import { today } from '@tkotosz/adventure-kit/words';
import { ErrorNote } from '../../../ui/parts.tsx';
import { useApi } from '../../../useApi.ts';
import { loadPlanPictures, loadTripPlan, withPictures, type TripPlan } from '../../api.ts';
import { fileName, takeAlongFile } from './makeFile.ts';

/** Its script, built with the app (`vite.take-along.ts`). */
const SCRIPT = '/take-along.js';

async function loadScript(): Promise<string> {
  const answer = await fetch(SCRIPT);
  // an address the server does not know gives the app's page
  if (!answer.ok || !/javascript/.test(answer.headers.get('content-type') ?? '')) throw new Error('The file could not be made: the app has to be loaded again.');
  return answer.text();
}

/** Saves the plan, as it is by now, as one file that opens without a network: all its days, the pictures and the page for the road. */
export function TakeAlong({ plan: { trip }, token, onSessionExpired }: { plan: TripPlan; token: string; onSessionExpired: () => void }) {
  const { busy, error, run } = useApi(onSessionExpired);
  const save = () =>
    run(async () => {
      // the page may have been open since before Claude changed it
      const [script, plan, pictures] = await Promise.all([loadScript(), loadTripPlan(token, trip.id), loadPlanPictures(token, trip.id)]);
      if (plan === null) throw new Error('This trip is gone.');
      const whole = { ...plan, days: plan.days.map((day) => withPictures(day, pictures)) };
      const address = URL.createObjectURL(new Blob([takeAlongFile(whole, script, today())], { type: 'text/html' }));
      const link = document.createElement('a');
      link.href = address;
      link.download = fileName(plan.trip.name);
      link.click();
      // the browser may still be reading it
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
    });
  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14" />
        </svg>
        Take it along
      </button>
      <ErrorNote message={error} />
    </>
  );
}
