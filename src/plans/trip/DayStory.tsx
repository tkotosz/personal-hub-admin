import { count, kilometers } from '@tkotosz/adventure-kit/words';
import type { ReactNode } from 'react';
import type { TripDay } from '../../trips/api.ts';
import { Link } from '../../ui/Link.tsx';
import type { PlanPointKind, PlanRoute, PlanSight, TripPlan } from '../api.ts';
import { lossOf } from '../loss.ts';
import { Rich } from '../text.tsx';
import { gpxFileOf, type GpxFile } from './files.ts';
import { climbFigures, Figures, type Figure } from './Overview.tsx';
import { Backup, Fold, Night, Outside, Times } from './parts.tsx';
import { POINT_KINDS, Sign } from './signs.tsx';
import { pictureOf, sightId } from './Stage.tsx';
import { asChosen, changesToo, climbText, dayText, downText, lasting, routeText, untitled, type DayAsChosen } from './words.ts';

type Props = {
  plan: TripPlan;
  day: DayAsChosen;
  /** The day as it was done, when something was. */
  done: TripDay | null;
  /** Where its photos and notes are. */
  storyAddress: string;
  isOver: boolean;
  busy: boolean;
  /** The map, where the page has one between its parts. */
  stage: ReactNode;
  other: number | null;
  kinds: ReadonlySet<PlanPointKind>;
  navigate: (to: string) => void;
  onVersion: (version: number) => void;
  onOther: (place: number | null) => void;
  onKind: (kind: PlanPointKind) => void;
  onGpx: (file: GpxFile) => void;
};

/** One day of a plan: when, where one sleeps, what to know, the other ways it can go, what there is to see and what is along the way. */
export function DayStory({ plan, day, done, storyAddress, isOver, busy, stage, other, kinds, navigate, onVersion, onOther, onKind, onGpx }: Props) {
  const { trip } = plan;
  const { route, way, number } = day;
  const title = day.title ?? untitled(isOver);
  const address = `/trips/${encodeURIComponent(trip.id)}`;
  const next = plan.days.find((one) => one.number === number + 1);
  const gpx = gpxFileOf(route, title);
  const changed = changesToo(day, trip);
  const wentDown = done === null ? null : downText(done.elevationLossMeters);
  return (
    <>
      <p className="plan-date">
        {dayText(day.day)}
        {day.label !== null && ` · ${day.label}`}
      </p>
      <h1>{title}</h1>
      {day.lead !== null && (
        <p className="plan-lead">
          <Rich text={day.lead} />
        </p>
      )}
      {day.version === 0 && <p className="plan-empty">{isOver ? 'Nothing was planned for this day.' : 'Nothing is planned for this day yet. Tell Claude what you have in mind for it.'}</p>}
      {route !== null && route.distanceMeters > 0 && <Figures facts={numbersOf(route)} />}
      {!isOver && day.open.length > 0 && (
        <div className="plan-unsettled">
          <b>Not settled</b>
          {day.open.map((what, i) => (
            <p key={i}>{what}</p>
          ))}
        </div>
      )}
      {done !== null ? (
        <div className="plan-done">
          <b>
            {day.kind === 'HIKE' ? 'Walked' : 'Rode'} {[kilometers(done.distanceMeters), done.elevationGainMeters > 0 && `${climbText(done.elevationGainMeters)} up`, wentDown !== null && `${wentDown} down`].filter(Boolean).join(', ')}
          </b>
          <small>
            {route !== null && route.distanceMeters > 0 && `Planned ${routeText(route)}. `}
            <Link className="plan-link" to={storyAddress} navigate={navigate}>
              Photos and your note
            </Link>
          </small>
        </div>
      ) : (
        day.brief !== null && !isOver && <p className="plan-brief">{day.brief}</p>
      )}
      {stage}
      {way !== null && way.times.length > 0 && (
        <section>
          <h2>Times</h2>
          {day.versions.length > 1 && (
            <div className="plan-versions" role="group" aria-label="Which plan">
              {day.versions.map(({ name }, i) => (
                <button key={i} type="button" aria-pressed={i === day.chosen} disabled={busy} onClick={() => i !== day.chosen && onVersion(i)}>
                  {name}
                </button>
              ))}
            </div>
          )}
          <Times times={way.times} year={day.day.slice(0, 4)} />
          {day.timesNote !== null && (
            <p className="plan-hint">
              <Rich text={day.timesNote} />
            </p>
          )}
          {day.timeZone !== null && day.timeZone !== plan.timeZone && <p className="plan-hint">In the time of {day.timeZone.split('/').at(-1)!.replaceAll('_', ' ')}.</p>}
          {changed !== null && <p className="plan-hint">Choosing another one changes {changed}, too.</p>}
        </section>
      )}
      {day.night !== null && (
        <section>
          <h2>The night</h2>
          <Night night={day.night} />
        </section>
      )}
      {day.notes.length > 0 && (
        <section>
          <h2>Good to know</h2>
          <div className="plan-notes">
            {day.notes.map(({ what, note }, i) => (
              <div key={i}>
                <h3>
                  <Rich text={what} />
                </h3>
                {note !== null && (
                  <p>
                    <Rich text={note} />
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {(day.otherWays.length > 0 || day.backup !== null) && (
        <section>
          <h2>Another way</h2>
          {day.otherWays.length > 0 && (
            <ul className="plan-ways">
              {day.otherWays.map(({ name, when, minutes, route: its }, i) => {
                const file = gpxFileOf(its, `${title}, ${name}`);
                const down = downText(lossOf(its));
                return (
                  <li key={i}>
                    <div>
                      <h3>
                        {name}, {kilometers(its.distanceMeters)}
                      </h3>
                      {when !== null && <p>{when}</p>}
                      <small>{[its.climbMeters > 0 && `${climbText(its.climbMeters)} ${down === null ? 'of climbing' : 'up'}`, down !== null && `${down} down`, minutes !== null && `about ${lasting(minutes)}`, ...its.facts.map((fact) => `${fact.name.toLowerCase()} ${fact.value}`)].filter(Boolean).join(', ')}</small>
                    </div>
                    <div className="plan-acts">
                      {its.line !== '' && (
                        <button type="button" className="btn" aria-pressed={other === i} onClick={() => onOther(other === i ? null : i)}>
                          {other === i ? 'Hide' : 'Show'}
                        </button>
                      )}
                      {file !== null && (
                        <button type="button" className="btn" aria-label={`GPX file of ${name}`} disabled={busy} onClick={() => onGpx(file)}>
                          <Sign name="down" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {day.backup !== null && <Backup backup={day.backup} />}
        </section>
      )}
      {day.sights.length > 0 && <Sights sights={day.sights} />}
      {route !== null && route.points.length > 0 && <AlongTheWay route={route} kinds={kinds} onKind={onKind} />}
      {gpx !== null && (
        <section className="plan-acts">
          <button type="button" className="btn" disabled={busy} onClick={() => onGpx(gpx)}>
            <Sign name="down" /> GPX file for the {day.kind === 'HIKE' ? 'watch' : 'bike computer'}
          </button>
        </section>
      )}
      {next !== undefined && (
        <Link className="plan-next" to={`${address}/day/${next.number}`} navigate={navigate}>
          <span>
            <small>{dayText(next.day)}</small>
            {asChosen(next).title ?? untitled(isOver)}
          </span>
          <Sign name="right" />
        </Link>
      )}
    </>
  );
}

/** A way without a line is only a guess. What there is none of says nothing. */
function numbersOf(route: PlanRoute): Figure[] {
  const { distanceMeters, climbMeters, line, facts } = route;
  return [
    [`${line === '' ? 'about ' : ''}${kilometers(distanceMeters)}`, 'distance'],
    ...climbFigures(climbMeters, lossOf(route)),
    ...facts.filter(({ value }) => !/^0 /.test(value)).map(({ name, value }): Figure => [value, name.toLowerCase()]),
  ];
}

function Sights({ sights }: { sights: PlanSight[] }) {
  const credits = sights.filter(({ credit }) => credit !== null);
  return (
    <section>
      <h2>Sights</h2>
      <ul className="plan-sights">
        {sights.map(({ name, where, text, url, picture }, i) => (
          <li key={i} id={sightId(i)}>
            {picture != null && (
              <Outside url={url}>
                <img src={pictureOf(picture)} alt="" width={600} height={400} loading="lazy" />
              </Outside>
            )}
            <h3>
              <Outside url={url}>{name}</Outside>
            </h3>
            {where !== null && <small>{where}</small>}
            {text !== null && (
              <p>
                <Rich text={text} />
              </p>
            )}
          </li>
        ))}
      </ul>
      {credits.length > 0 && (
        <Fold title="Who took the photos">
          <ul className="plan-credits">
            {credits.map(({ name, credit }, i) => (
              <li key={i}>
                {name}: <Rich text={credit!} />
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </section>
  );
}

/** Nearer than this is at the way. */
const BESIDE = 30;

function AlongTheWay({ route: { points }, kinds, onKind }: { route: PlanRoute; kinds: ReadonlySet<PlanPointKind>; onKind: (kind: PlanPointKind) => void }) {
  const there = (Object.keys(POINT_KINDS) as PlanPointKind[]).filter((kind) => points.some((point) => point.kind === kind));
  const shown = points.filter(({ kind }) => kinds.has(kind));
  return (
    <section>
      <h2>Along the way</h2>
      <div className="plan-kinds" role="group" aria-label="What to show">
        {there.map((kind) => (
          <button key={kind} type="button" aria-pressed={kinds.has(kind)} style={{ '--kind': POINT_KINDS[kind].color } as React.CSSProperties} onClick={() => onKind(kind)}>
            <Sign name={kind} />
            {POINT_KINDS[kind].label} {count(points.filter((point) => point.kind === kind).length)}
          </button>
        ))}
      </div>
      <ul className="plan-points" aria-label="Along the way">
        {shown.map(({ kind, name, alongMeters, offMeters, opening, note, url }, i) => {
          const about = [offMeters !== null && offMeters > BESIDE && `${count(offMeters)} m off the route`, opening !== null && `open ${opening}`, note].filter(Boolean).join(' · ');
          return (
            <li key={i} style={{ '--kind': POINT_KINDS[kind].color } as React.CSSProperties}>
              <span className="far">{Math.round(alongMeters / 1000)}</span>
              <Sign name={kind} />
              <span>
                <Outside url={url}>{name}</Outside>
                {about !== '' && <small>{about}</small>}
              </span>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="plan-hint">Nothing chosen.</p>}
    </section>
  );
}
