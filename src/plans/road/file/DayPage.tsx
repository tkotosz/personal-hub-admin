import { count, weekday } from '@tkotosz/adventure-kit/words';
import type { PlanPoint, TripPlan } from '../../api.ts';
import { lossOf } from '../../loss.ts';
import { Rich } from '../../text.tsx';
import { choosing, type DayChoices, type RoadDay } from '../choices.ts';
import { DrawnLine } from '../DrawnLine.tsx';
import { Heights } from '../Heights.tsx';
import { Night, Notes, NotSettled, Section, Times, UpAndDown } from '../parts.tsx';
import { Backup, inColor, type RoadLinks } from '../RoadView.tsx';
import { POINTS, Sign } from '../signs.tsx';
import { climbWords, dayMonth, duration, titleOf, zoneText } from '../words.ts';

const offText = ({ offMeters, opening, note }: PlanPoint): string => [(offMeters ?? 0) > 30 && `${offMeters} m off the route`, opening !== null && `open ${opening}`, note].filter(Boolean).join(' · ');

type Props = { plan: TripPlan; days: RoadDay[]; day: RoadDay; choose: (changes: DayChoices) => void; links: RoadLinks; today: string | null };

/** A day of the plan, in the file to take along. */
export function DayPage({ plan, days, day, choose, links, today }: Props) {
  const [before, after] = [days[day.number - 2], days[day.number]];
  const { route } = day;
  const down = route === null ? null : lossOf(route);
  const hasLine = route !== null && route.line !== '';
  const facts = route === null ? [] : [...(route.distanceMeters > 0 ? [{ name: 'distance', value: `${count(route.distanceMeters / 1000)} km` }] : []), ...(route.climbMeters > 0 || down ? [{ name: 'climbing', value: <UpAndDown up={route.climbMeters} down={down} /> }] : []), ...route.facts.filter(({ value }) => !value.startsWith('0 '))];
  const kinds = Object.entries(POINTS).map(([kind, { sign, name }]) => ({ sign, name, points: route?.points.filter((point) => point.kind === kind) ?? [] })).filter(({ points }) => points.length > 0);
  const credits = day.sights.filter((sight) => sight.credit !== null);
  return (
    <div className="road plain" style={inColor(plan)}>
      <main tabIndex={-1}>
        <nav className="top" aria-label="Trip">
          <a href={links.plan}>
            <Sign of="left" />
            {plan.trip.name}
          </a>
          <span>
            {before !== undefined && (
              <a href={links.day(before.number)} aria-label="The day before">
                <Sign of="left" />
              </a>
            )}
            {after !== undefined && (
              <a href={links.day(after.number)} aria-label="The next day">
                <Sign of="right" />
              </a>
            )}
          </span>
        </nav>
        <p className="date">{[`${weekday(day.day)} ${dayMonth(day.day)}`, day.label].filter((part) => part !== null).join(' · ')}</p>
        <h1>{titleOf(day)}</h1>
        {day.lead !== null && (
          <p>
            <Rich text={day.lead} />
          </p>
        )}
        {today !== null && (
          <div className="acts">
            <a className="btn main" href={today}>
              Today
            </a>
          </div>
        )}
        {facts.length > 0 && (
          <dl className="figures">
            {facts.map(({ name, value }) => (
              <div key={name}>
                <dt>{name.toLowerCase()}</dt>
                <dd className="num">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <NotSettled open={day.open} />
        {day.brief !== null && <p className="brief">{day.brief}</p>}
        {hasLine && (
          <>
            <div className="line">
              <DrawnLine days={[day]} label="The line of the day" />
            </div>
            <Heights route={route} />
          </>
        )}
        {(day.times.length > 0 || day.versions.length > 1) && (
          <Section title="Times">
            {day.versions.length > 1 && (
              <div className="pick" role="group" aria-label="Which plan">
                {day.versions.map(({ name }, i) => (
                  <button type="button" key={name} aria-pressed={i === day.picked} onClick={() => choose(choosing(plan.days, day, i))}>
                    {name}
                  </button>
                ))}
              </div>
            )}
            <Times times={day.times} year={day.day.slice(0, 4)} />
            {day.timeZone !== null && day.timeZone !== plan.timeZone && (
              <p className="hint">
                All times are {zoneText(day.timeZone)} ({day.timeZone}).
              </p>
            )}
            {day.timesNote !== null && (
              <p className="hint">
                <Rich text={day.timesNote} />
              </p>
            )}
          </Section>
        )}
        {day.night !== null && (
          <Section title="The night">
            <Night night={day.night} />
          </Section>
        )}
        {day.notes.length > 0 && (
          <Section title="Good to know">
            <Notes notes={day.notes} />
          </Section>
        )}
        {(day.otherWays.length > 0 || day.backup !== null) && (
          <Section title="Another way">
            {day.otherWays.map(({ name, when, minutes, route: way }) => (
              <div className="way" key={name}>
                <h3>
                  {name}, {count(way.distanceMeters / 1000)} km
                </h3>
                {when !== null && <p>{when}</p>}
                <small>{[...climbWords(way), minutes !== null && `about ${duration(minutes)}`].filter(Boolean).join(', ')}</small>
              </div>
            ))}
            {day.backup !== null && (
              <details>
                <summary>{day.backup.title}</summary>
                <Backup backup={day.backup} />
                <p>
                  <Rich text={[day.backup.note, day.backup.tooLate].filter((part) => part !== null).join(' ')} />
                </p>
              </details>
            )}
          </Section>
        )}
        {day.sights.length > 0 && (
          <Section title="Sights">
            <ul className="sights">
              {day.sights.map(({ name, where, text, url, picture }) => (
                <li key={name}>
                  {picture != null && <img src={`data:image/webp;base64,${picture}`} alt="" width="600" height="400" />}
                  <h3>{url === null ? name : <Rich text={`[${name.replace(/[[\]]/g, '')}](${url})`} />}</h3>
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
              <details>
                <summary>Who took the photos</summary>
                {credits.map(({ name, credit }) => (
                  <p key={name}>
                    {name}: <Rich text={credit!} />
                  </p>
                ))}
              </details>
            )}
          </Section>
        )}
        {kinds.length > 0 && (
          <Section title="Along the way">
            {kinds.map(({ sign, name, points }) => (
              <details key={name}>
                <summary>
                  <Sign of={sign} />
                  {name} <small className="num">{points.length}</small>
                </summary>
                <ul className="points">
                  {points.map((point, i) => (
                    <li key={i}>
                      <span className="num">{Math.round(point.alongMeters / 1000)}</span>
                      <span>
                        {point.url === null ? point.name : <Rich text={`[${point.name.replace(/[[\]]/g, '')}](${point.url})`} />}
                        {offText(point) !== '' && <small>{offText(point)}</small>}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </Section>
        )}
        {route?.fileName != null && <p className="hint">Route file for the {day.kind === 'HIKE' ? 'watch' : 'bike computer'}: {route.fileName}</p>}
        {after !== undefined && (
          <a className="next" href={links.day(after.number)}>
            <span>
              <small>
                {weekday(after.day)} {dayMonth(after.day)}
              </small>
              {titleOf(after)}
            </span>
            <Sign of="right" />
          </a>
        )}
      </main>
    </div>
  );
}
