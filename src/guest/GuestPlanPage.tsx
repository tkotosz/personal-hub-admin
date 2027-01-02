import { useEffect, useMemo, useState } from 'react';
import type { PlanPictures } from '../plans/api.ts';
import { PlanView } from '../plans/trip/PlanView.tsx';
import { loadSights, planOf, saveShared, type GuestTrip } from './copy.ts';

type Props = {
  trip: GuestTrip;
  /** Of the trip: `/trip/<address>`. */
  address: string;
  /** The number of the day that is open; null: the trip as a whole. */
  number: number | null;
  navigate: (to: string) => void;
};

/** What is planned for a shared trip: the owner's page without anything to change. */
export function GuestPlanPage({ trip, address, number, navigate }: Props) {
  const plan = useMemo(() => planOf(trip)!, [trip]);
  const [pictures, setPictures] = useState<PlanPictures>();
  const [busy, setBusy] = useState(false);
  /** Null while nothing went wrong. */
  const [failed, setFailed] = useState<'file' | 'pictures' | null>(null);
  const hasSights = (plan.days.find((day) => day.number === number)?.sights.length ?? 0) > 0;

  // once a day shows some, and again when the plan is another one
  useEffect(() => {
    if (!hasSights) return;
    let isLeft = false;
    loadSights(address).then(
      (loaded) => !isLeft && setPictures(loaded),
      () => !isLeft && setFailed('pictures'),
    );
    return () => {
      isLeft = true;
    };
  }, [address, hasSights, trip]);

  return (
    <PlanView
      plan={plan}
      number={number}
      trip={trip}
      address={address}
      pictures={pictures}
      owner={null}
      bar={null}
      notes={
        failed !== null && (
          <p className="error" role="alert">
            {failed === 'file' ? 'The file could not be loaded. Try again in a moment.' : 'The pictures of the sights could not be loaded.'}
          </p>
        )
      }
      busy={busy}
      navigate={navigate}
      onFile={(file) => {
        setBusy(true);
        setFailed(null);
        saveShared(address, file)
          .catch(() => setFailed('file'))
          .finally(() => setBusy(false));
      }}
    />
  );
}
