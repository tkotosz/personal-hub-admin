import { Facts, type Fact } from '@tkotosz/adventure-kit/ui';
import { count, kilometers } from '@tkotosz/adventure-kit/words';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from '../../ui/Link.tsx';
import type { PlanDay, PlanNote, PlanPointKind, PlanRoute, PlanSight, PlanStop, TripPlan } from '../api.ts';
import { lossOf } from '../loss.ts';
import { hoursOn } from '../road/opening.ts';
import { Rich } from '../text.tsx';
import type { Along, Place } from './along.ts';
import { directionsAddress, homeOf, isBack, stopsText } from './drives.ts';
import { gpxFileOf, type Download } from './files.ts';
import { Backup, Fold, Night, Outside, Times } from './parts.tsx';
import { POINT_KINDS, Sign } from './signs.tsx';
import { pictureOf } from './Stage.tsx';
import { asChosen, changesToo, climbFacts, climbText, dayText, downText, lasting, routeText, untitled, type DayAsChosen, type DoneDay } from './words.ts';
import type { OwnersTools } from './PlanView.tsx';

type Props = {
  plan: TripPlan;
  day: DayAsChosen;
  /** The day as it was done, when something was. */
  done: DoneDay | null;
  /** The page of the trip: its days are below it. */
  address: string;
  /** What only the owner can do and see; null for a guest. */
  owner: OwnersTools | null;
  /** The version that is the plan: a guest can look at another one. */
  planned: number;
  isOver: boolean;
  busy: boolean;
  /** The map, where the page has one between its parts. */
  stage: ReactNode;
  other: number | null;
  along: Along;
  /** What of it is shown, and the kinds that are not. */
  shown: Along;
  hidden: ReadonlySet<PlanPointKind>;
  navigate: (to: string) => void;
  onVersion: (version: number) => void;
  onOther: (place: number | null) => void;
  onKind: (kind: PlanPointKind) => void;
  onFile: (file: Download) => void;
};

/** One day of a plan: when, what to look out for, how to get there, where one sleeps, what to know, the other ways it can go, and what is along the way. */
export function DayStory({ plan, day, done, address, owner, planned, isOver, busy, stage, other, along, shown, hidden, navigate, onVersion, onOther, onKind, onFile }: Props) {
  const { trip } = plan;
  const { route, way, number } = day;
  const title = day.title ?? untitled(isOver);
  const next = plan.days.find((one) => one.number === number + 1);
  const changed = changesToo(day, trip);
  const wentDown = done === null ? null : downText(done.elevationLossMeters);
  return (
    <>
      <div className="trip-heading">
        <h1>{title}</h1>
        <p className="trip-sub">
          {dayText(day.day)}
          {day.label !== null && ` · ${day.label}`}
        </p>
      </div>
      {day.version === 0 && <p className="plan-empty">{isOver ? 'Nothing was planned for this day.' : owner === null ? 'Nothing is planned for this day yet.' : 'Nothing is planned for this day yet. Tell Claude what you have in mind for it.'}</p>}
      {route !== null && route.distanceMeters > 0 && <Facts facts={factsOf(route)} className="trip-totals" />}
      {done !== null && (
        <div className="plan-done">
          <b>
            {day.kind === 'HIKE' ? 'Walked' : 'Rode'} {[kilometers(done.distanceMeters), done.elevationGainMeters > 0 && `${climbText(done.elevationGainMeters)} up`, wentDown !== null && `${wentDown} down`].filter(Boolean).join(', ')}
          </b>
          <small>
            {route !== null && route.distanceMeters > 0 && `Planned ${routeText(route)}. `}
            {owner !== null && (
              <Link className="plan-link" to={owner.storyAddressOf(day.number)} navigate={navigate}>
                Photos and your note
              </Link>
            )}
          </small>
        </div>
      )}
      {day.lead !== null && (
        <p className="trip-text">
          <Rich text={day.lead} />
        </p>
      )}
      {day.warnings.length > 0 && <Warnings warnings={day.warnings} />}
      {stage}
      <Resources day={day} home={homeOf(plan.days)} gpx={gpxFileOf(route, title)} busy={busy} onFile={onFile} />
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
          {owner !== null && changed !== null && <p className="plan-hint">Choosing another one changes {changed}, too.</p>}
          {day.chosen !== planned && (
            <p className="plan-hint" role="status">
              The plan is “{day.versions[planned]?.name}”. This is the other way it could go.
            </p>
          )}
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
                        <button type="button" className="btn" aria-label={`GPX file of ${name}`} disabled={busy} onClick={() => onFile(file)}>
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
      {along.onTheWay.length + along.elsewhere.length > 0 && <AlongTheWay along={along} shown={shown} sights={day.sights} weekday={weekdayOf(day.day)} hidden={hidden} onKind={onKind} />}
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
function factsOf(route: PlanRoute): Fact[] {
  const { distanceMeters, climbMeters, line, facts } = route;
  return [
    { number: `${line === '' ? 'about ' : ''}${kilometers(distanceMeters)}`, text: 'distance' },
    ...climbFacts(climbMeters, lossOf(route)),
    ...facts.filter(({ value }) => !/^0 /.test(value)).map(({ name, value }): Fact => ({ number: value, text: name.toLowerCase() })),
  ];
}

const Warnings = ({ warnings }: { warnings: PlanNote[] }) => (
  <section className="plan-warnings">
    <h2>Warnings</h2>
    <ul aria-label="Warnings">
      {warnings.map(({ what, note }, i) => (
        <li key={i}>
          <Sign name="WARNING" />
          <div>
            <b>
              <Rich text={what} />
            </b>
            {note !== null && (
              <p>
                <Rich text={note} />
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  </section>
);

/** What one takes from here on the day: the file, the travel, and pages elsewhere. */
function Resources({ day: { kind, drives, links }, home, gpx, busy, onFile }: { day: PlanDay; home: PlanStop | null; gpx: Download | null; busy: boolean; onFile: Props['onFile'] }) {
  if (gpx === null && drives.length + links.length === 0) return null;
  return (
    <section>
      <h2>Resources</h2>
      <ul className="plan-resources" aria-label="Resources">
        {gpx !== null && (
          <li>
            <button type="button" disabled={busy} onClick={() => onFile(gpx)}>
              <Sign name="way" />
              <span>
                <b>GPX file for the {kind === 'HIKE' ? 'watch' : 'bike computer'}</b>
                <small>{gpx.name}</small>
              </span>
              <i className="plan-chip">
                <Sign name="down" />
              </i>
            </button>
          </li>
        )}
        {drives.map((drive, i) => {
          const atStops = drive.stops.filter(({ what }) => what !== null).map(({ name, what }) => `${name}: ${what}`);
          return (
            <li key={`drive ${i}`} className={isBack(drives, i, home) ? 'way-back' : 'way-there'}>
              <Outside url={directionsAddress(drive)}>
                <Sign name="car" />
                <span>
                  <b>{stopsText(drive)}</b>
                  <small>{[drive.name, drive.minutes !== null && lasting(drive.minutes), drive.distanceMeters !== null && kilometers(drive.distanceMeters), 'in Google Maps'].filter(Boolean).join(' · ')}</small>
                  {atStops.length > 0 && <small>{atStops.join(' · ')}</small>}
                </span>
                <i className="plan-chip">
                  <Sign name="out" />
                </i>
              </Outside>
            </li>
          );
        })}
        {links.map(({ name, url, note }, i) => (
          <li key={`link ${i}`}>
            <Outside url={url}>
              <Sign name="page" />
              <span>
                <b>{name}</b>
                {note !== null && <small>{note}</small>}
              </span>
              <i className="plan-chip">
                <Sign name="out" />
              </i>
            </Outside>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Nearer than this is at the way. */
const BESIDE = 30;

/** What is along the way in its order, and what there is to see: first what is on the way, then the rest. */
function AlongTheWay({ along: { onTheWay, elsewhere }, shown: { onTheWay: there, elsewhere: rest }, sights, weekday, hidden, onKind }: { along: Along; shown: Along; sights: PlanSight[]; weekday: number; hidden: Props['hidden']; onKind: Props['onKind'] }) {
  const all = [...onTheWay, ...elsewhere];
  const countOf = (kind: PlanPointKind) => all.filter(({ kinds }) => kinds.includes(kind)).length;
  const credits = sights.filter(({ credit }) => credit !== null);
  const title = onTheWay.length > 0 ? 'Along the way' : 'Sights';
  return (
    <section>
      <h2>{title}</h2>
      <div className="plan-kinds" role="group" aria-label="What to show">
        {(Object.keys(POINT_KINDS) as PlanPointKind[])
          .filter((kind) => countOf(kind) > 0)
          .map((kind) => (
            <button key={kind} type="button" aria-pressed={!hidden.has(kind)} style={colorOf(kind)} onClick={() => onKind(kind)}>
              <Sign name={kind} />
              {POINT_KINDS[kind].label} {count(countOf(kind))}
            </button>
          ))}
      </div>
      {there.length > 0 && <Places places={there} label={title} weekday={weekday} />}
      {rest.length > 0 && (
        <>
          {onTheWay.length > 0 && <h3 className="plan-elsewhere">Not on the way</h3>}
          <Places places={rest} label={onTheWay.length > 0 ? 'Not on the way' : title} weekday={weekday} />
        </>
      )}
      {there.length + rest.length === 0 && <p className="plan-hint">Nothing chosen.</p>}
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

const colorOf = (kind: PlanPointKind) => ({ '--kind': POINT_KINDS[kind].color }) as CSSProperties;

/** Monday is 0. */
const weekdayOf = (day: string): number => (new Date(`${day}T00:00Z`).getUTCDay() + 6) % 7;

/** Opening hours are those of the day; as they came when they can't be read. */
const Places = ({ places, label, weekday }: { places: Place[]; label: string; weekday: number }) => (
  <ul className="plan-points" aria-label={label}>
    {places.map(({ id, kinds, name, alongMeters, offMeters, opening, note, where, text, url, picture, isSight }) => {
      const about = [where, offMeters !== null && offMeters > BESIDE && `${count(offMeters)} m off the route`, opening !== null && (hoursOn(opening, weekday) ?? `open ${opening}`), note].filter(Boolean).join(' · ');
      return (
        <li key={id} id={id} tabIndex={-1} className={isSight ? 'sight' : undefined}>
          <span className="far">{alongMeters !== null && Math.round(alongMeters / 1000)}</span>
          <span className="signs">
            {kinds.map((kind) => (
              <i key={kind} style={colorOf(kind)}>
                <Sign name={kind} />
              </i>
            ))}
          </span>
          <div>
            <b>
              <Outside url={url}>{name}</Outside>
            </b>
            {about !== '' && <small>{about}</small>}
            {text !== null && (
              <p>
                <Rich text={text} />
              </p>
            )}
          </div>
          {picture !== null && (
            <Outside url={url}>
              <img src={pictureOf(picture)} alt={name} width={600} height={400} loading="lazy" />
            </Outside>
          )}
        </li>
      );
    })}
  </ul>
);
