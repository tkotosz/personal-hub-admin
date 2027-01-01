import { count, weekday } from '@tkotosz/adventure-kit/words';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PlanPointKind, TripPlan } from '../api.ts';
import { colorOf } from '../color.ts';
import { Rich } from '../text.tsx';
import { shopHolidaysOf } from '../year/holidays.ts';
import { cardOf, type CardAction, type RoadCard } from './card.ts';
import { choosing, roadDays, type DayChoices, type RoadDay } from './choices.ts';
import { DrawnLine } from './DrawnLine.tsx';
import { Heights } from './Heights.tsx';
import { clocksIn, endPlace, momentIn, sunset } from './moment.ts';
import { openAt } from './opening.ts';
import { Call, Night, Notes, NotSettled, Section, Times } from './parts.tsx';
import { POINTS, Sign } from './signs.tsx';
import { moved, positionOf, type Position } from './times.ts';
import { around, timeAt } from './way.ts';
import { climbWords, clock, dayMonth, duration, numbersOf, titleOf, zoneText } from './words.ts';

/** Where the links of the page lead: to the addresses of the app, or within the file to take along. */
export type RoadLinks = { plan: string; day: (number: number) => string };
type Props = { plan: TripPlan; choices: DayChoices; choose: (changes: DayChoices) => void; now: Date; links: RoadLinks };
type SheetName = 'late' | 'ways' | 'call';

/** The trip's color, for the styles. */
export const inColor = ({ trip, head }: TripPlan) => ({ '--c': colorOf(head.color, trip.id) }) as CSSProperties;

/** The day of today on the road: the one thing to know now, its times as late as they are, and what comes next on the way. Null when the trip is not on. */
export function RoadView({ plan, choices, choose, now, links }: Props) {
  const days = roadDays(plan.days, choices);
  const moment = momentIn(days, plan.timeZone, choices, now);
  if (moment === null) return null;
  // another day is another page: nothing stays open from the one before
  return <Today key={moment.index} plan={plan} days={days} {...moment} choices={choices} choose={choose} now={now} links={links} />;
}

/** What is asked for along the way, the nearest of each; further beside it nobody goes. */
const AHEAD: PlanPointKind[] = ['WATER', 'BAKERY', 'SHOP', 'FOOD', 'SWIM', 'CAMP'];
const AHEAD_ON_FOOT: PlanPointKind[] = [...AHEAD, 'SHELTER'];
const HAVE_HOURS: string[] = ['BAKERY', 'SHOP', 'FOOD'];
const TOO_FAR_OFF = 600;
/** One is there already. */
const TOO_NEAR = 300;

function Today({ plan, days, index, minute, zone, choices, choose, now, links }: Props & { days: RoadDay[]; index: number; minute: number; zone: string }) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  /** While the kilometer is being slid. */
  const [sliding, setSliding] = useState<number | null>(null);
  const day = days[index];
  const tomorrow = days[index + 1];
  const choice = choices[day.day] ?? {};
  const change = (changes: DayChoices, isOver = true) => {
    choose(changes);
    setSheet(null);
    if (isOver) scrollTo(0, 0);
  };

  const position = positionOf(day, choice, minute);
  const state = moved(day, choice, minute, position);
  const place = endPlace(days, index);
  const sunsetAt = place === null ? null : sunset(place, day.day, zone);
  const card = cardOf({ day, tomorrow, minute, choice, position, moved: state, sunset: sunsetAt });
  const { route } = day;
  const length = (route?.distanceMeters ?? 0) / 1000;
  const ownClock = now.getHours() * 60 + now.getMinutes();
  // said when it is not the one of the trip, or not the one of this phone
  const isOtherZone = (day.timeZone !== null && day.timeZone !== plan.timeZone) || clocksIn(zone, now).minute !== ownClock;
  const late = choice.late ?? 0;
  const isLate = late > 0 && (position.isLate || state.times.some((time) => !time.isPast && (time.isLate || time.unsure !== null || time.isLost)));
  const start = position.isGuess ? ` and a start at ${clock(position.known.at)}` : '';
  /** What the kilometer is from. */
  const from = !position.isSet
    ? `, by the plan${start}. Slide to where you are`
    : position.km === position.known.km
      ? `, as you set it at ${clock(position.known.at)}`
      : `, reckoned from km ${position.known.km}, where you were at ${clock(position.known.at)}. Slide to where you are`;

  const act = (action: Exclude<CardAction, { kind: 'call' }>) => {
    if (action.kind === 'ways') setSheet('ways');
    else if (action.kind === 'take') change(choosing(plan.days, day, action.version));
    else if (action.kind === 'left') change({ [day.day]: { onTheWay: action.what } });
    else change({ [day.day]: { late: action.minutes, lateAt: minute, onTheWay: undefined } });
  };
  const setLate = (minutes: number) => change({ [day.day]: { late: minutes, lateAt: minute, onTheWay: undefined } });

  return (
    <div className="road" style={inColor(plan)}>
      <main tabIndex={-1}>
        <nav className="top" aria-label="Trip">
          <a href={links.plan}>
            <Sign of="left" />
            All days
          </a>
          <a href={links.day(day.number)}>The whole day</a>
        </nav>
        <p className="date">
          {weekday(day.day)} {dayMonth(day.day)}, {clock(minute)}
          {isOtherZone && ` ${zoneText(zone)}`}
        </p>
        <h1>{titleOf(day)}</h1>
        <p>
          {[isLate && state.times.length === 0 && `${late} min late`, length > 0 && (position.isUnknown ? `${count(length)} km today` : `${count(Math.max(0, length - position.km))} km to go`), sunsetAt !== null && `sunset ${clock(sunsetAt)}`].filter(Boolean).join(' · ')}
        </p>
        <NotSettled open={day.open} />
        <Card card={card} act={act} />
        {state.times.length > 0 && (
          <Section title={<>Times{isLate && <span className="late">, {late} min late</span>}</>}>
            <Times times={state.times} year={day.day.slice(0, 4)} />
            {isOtherZone && <p className="hint">All times are {zoneText(zone)} ({zone}).</p>}
          </Section>
        )}
        {route !== null && length > 0 && (
          <Section title="Ahead of you">
            {route.line !== '' && <Heights route={route} at={sliding ?? (position.isUnknown ? null : position.km)} />}
            <label>
              <small>
                {position.isUnknown && sliding === null ? (
                  `${position.isSet ? `From km ${position.known.km} at ${clock(position.known.at)}` : `By the plan${start}`} you could be there by now. Slide to where you are`
                ) : (
                  <>
                    At km <b className="num">{sliding ?? position.km}</b>
                    {from}
                  </>
                )}
              </small>
              <Slider max={Math.floor(length)} value={sliding ?? position.km} onSlide={setSliding} onSet={(km) => (setSliding(null), change({ [day.day]: { km, kmAt: minute } }, false))} />
            </label>
            <Ahead day={day} position={position} minute={minute} zone={zone} />
          </Section>
        )}
        {day.night !== null && (
          <Section title="Tonight">
            <Night night={day.night} />
          </Section>
        )}
        {day.notes.length > 0 && (
          <Section title="Good to know">
            <Notes notes={day.notes.slice(0, 5)} />
          </Section>
        )}
      </main>
      {route !== null && route.line !== '' && (
        <aside>
          <DrawnLine days={[day]} label="The line of the day" />
        </aside>
      )}
      <nav className="bar" aria-label="On the road">
        <button type="button" onClick={() => setSheet('late')}>
          <Sign of="clock" />
          We are late
        </button>
        <button type="button" onClick={() => setSheet('ways')}>
          <Sign of="fork" />
          Another way
        </button>
        <button type="button" onClick={() => setSheet('call')}>
          <Sign of="phone" />
          Call
        </button>
        {tomorrow !== undefined && (
          <a href={links.day(tomorrow.number)}>
            <Sign of="right" />
            Tomorrow
          </a>
        )}
      </nav>
      {sheet === 'late' && (
        <Sheet title="How late are you?" onClose={() => setSheet(null)}>
          <p>Against the plan. Ferries and trains stay where they are, and you see if you still reach them.</p>
          <div className="big three">
            {[15, 30, 60].map((minutes) => (
              <button type="button" key={minutes} onClick={() => setLate(minutes)}>
                {minutes === 60 ? '1 hour' : `${minutes} min`}
              </button>
            ))}
          </div>
          {late > 0 && (
            <div className="big">
              <button type="button" onClick={() => setLate(0)}>
                Back on time
              </button>
            </div>
          )}
        </Sheet>
      )}
      {sheet === 'ways' && (
        <Sheet title={day.backup === null ? 'Another way' : 'The way around'} onClose={() => setSheet(null)}>
          <Ways day={day} minute={minute} links={links} onTake={(version) => change(choosing(plan.days, day, version))} />
        </Sheet>
      )}
      {sheet === 'call' && (
        <Sheet title="Call" onClose={() => setSheet(null)}>
          <div className="big">
            {numbersOf(day).map(({ name, phone, address }) =>
              address === null ? (
                <p key={phone}>
                  {name}: <span className="num">{phone}</span>
                </p>
              ) : (
                <a key={address} href={address}>
                  {name}
                  <small className="num">{phone}</small>
                </a>
              ),
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}

const Card = ({ card, act }: { card: RoadCard; act: (action: Exclude<CardAction, { kind: 'call' }>) => void }) => (
  <div className={card.isBad ? 'now bad' : 'now'} role="group" aria-label="Now">
    {card.label !== null && <span className="k">{card.label}</span>}
    {card.big !== null && <strong>{card.big}</strong>}
    <b>{card.what}</b>
    {card.lines.map((line, i) => (
      <p key={i}>
        <Rich text={line} />
      </p>
    ))}
    {card.actions.length > 0 && (
      <div className="acts">
        {card.actions.map((action) =>
          action.kind === 'call' ? (
            <Call key="call" phone={action.phone} label="Call" className={action.isMain === true ? 'btn main' : 'btn'} />
          ) : (
            <button type="button" className="btn" key={action.label} onClick={() => act(action)}>
              {action.label}
            </button>
          ),
        )}
      </div>
    )}
  </div>
);

/** The keys that move it, or say that it is right where it is. */
const SLIDER_KEYS = /^(Arrow|Page|Home$|End$|Enter$| $)/;

/** `onSlide` while it moves, `onSet` once it is let go, also where it stood before: for the browser that is no change. */
function Slider({ max, value, onSlide, onSet }: { max: number; value: number; onSlide: (km: number) => void; onSet: (km: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const set = useRef(onSet);
  set.current = onSet;
  useEffect(() => {
    const element = input.current!;
    /** What was set since it was touched: the browser tells of a change after the pointer is up, and before the key is. */
    let said: number | null = null;
    const onTouch = () => {
      said = null;
    };
    const onLetGo = () => {
      const km = Number(element.value);
      if (km !== said) set.current(km);
      said = km;
    };
    const onKeyUp = ({ key }: KeyboardEvent) => {
      if (SLIDER_KEYS.test(key)) onLetGo();
    };
    const stop = new AbortController();
    for (const name of ['pointerdown', 'keydown']) element.addEventListener(name, onTouch, stop);
    for (const name of ['pointerup', 'change']) element.addEventListener(name, onLetGo, stop);
    element.addEventListener('keyup', onKeyUp, stop);
    return () => stop.abort();
  }, []);
  return <input ref={input} type="range" min={0} max={max} value={value} onChange={(e) => onSlide(Number(e.target.value))} />;
}

/** The next water, food, swim and campsite, and on foot the next shelter, with whether it is open when one gets there. */
function Ahead({ day, position, minute, zone }: { day: RoadDay; position: Position; minute: number; zone: string }) {
  const points = day.route?.points ?? [];
  const here = position.km * 1000;
  const week = (new Date(`${day.day}T00:00Z`).getUTCDay() + 6) % 7;
  const next = (day.kind === 'HIKE' ? AHEAD_ON_FOOT : AHEAD).flatMap((kind) => points.find((point) => point.kind === kind && point.alongMeters > here + TOO_NEAR && (point.offMeters ?? 0) < TOO_FAR_OFF) ?? []).sort((a, b) => a.alongMeters - b.alongMeters);
  const has = (kinds: string[]) => points.some((point) => kinds.includes(point.kind));
  // the clocks do not tell the country: trips to its neighbors keep this zone, too
  const isPerhapsHoliday = zone === 'Europe/Budapest' && shopHolidaysOf(Number(day.day.slice(0, 4))).has(day.day);
  const none = [!has(['WATER']) && 'water', !has(HAVE_HOURS) && 'food'].filter(Boolean);
  return (
    <>
      {next.length > 0 && (
        <ul className="ahead" aria-label="Ahead of you">
          {next.map((point) => {
            const hours = openAt(point.opening, week, Math.max(minute, Math.round(timeAt(position.anchors, point.alongMeters))), isPerhapsHoliday);
            return (
              <li key={`${point.kind} ${point.alongMeters}`}>
                <Sign of={POINTS[point.kind].sign} />
                <span>
                  <b>{/^(water|tap)$/i.test(point.name) ? 'Water' : point.name}</b>
                  <small>
                    km {Math.round(point.alongMeters / 1000)}
                    {(point.offMeters ?? 0) > 60 && `, ${point.offMeters} m off`}
                    {hours !== null ? (
                      <>
                        {' · '}
                        <span className={hours.isOpen === null ? undefined : hours.isOpen ? 'open' : 'shut'}>{hours.text}</span>
                      </>
                    ) : (
                      HAVE_HOURS.includes(point.kind) && ' · hours not known'
                    )}
                  </small>
                </span>
                {!position.isUnknown && <span className="far num">{point.alongMeters - here < 500 ? '<1' : count((point.alongMeters - here) / 1000)} km</span>}
              </li>
            );
          })}
        </ul>
      )}
      {isPerhapsHoliday && next.some(({ kind }) => HAVE_HOURS.includes(kind)) && <p className="hint">It is a public holiday in Hungary: shops may be closed there.</p>}
      {none.length > 0 && <p className="hint">No {none.join(' or ')} in this plan yet: ask Claude to add the places along the line.</p>}
    </>
  );
}

/** Later than this one does not want to arrive. */
const LATE_ARRIVAL = 20 * 60 + 30;

/** What to do instead: around when the plan falls through, the other versions of the day, and other ways to go. */
function Ways({ day, minute, links, onTake }: { day: RoadDay; minute: number; links: RoadLinks; onTake: (version: number) => void }) {
  const { backup, otherWays, versions } = day;
  const way = backup === null || backup.legs.length === 0 ? null : around(day.kind, backup.legs, minute);
  return (
    <>
      {backup !== null && (
        <>
          {way !== null ? (
            <>
              <p>
                If you leave now, at {clock(minute)}
                {way.arrivesAt !== null && (
                  <>
                    , you are there at about <b>{clock(way.arrivesAt)}</b>, with the longest wait and no long stop
                  </>
                )}
                .
              </p>
              <ol className="steps now-on">
                {way.steps.map((step, i) => (
                  <li key={i}>
                    <span className="num">{step.when}</span>
                    <span>{step.what}</span>
                    <span className="num">{step.end}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <Backup backup={backup} />
          )}
          <p>
            {backup.note !== null && <Rich text={backup.note} />} {backup.tooLate !== null && (way === null || way.arrivesAt === null || way.arrivesAt > LATE_ARRIVAL) && <b><Rich text={backup.tooLate} /></b>}
          </p>
        </>
      )}
      {versions.length > 1 && (
        <div className="big" role="group" aria-label="Which plan">
          {versions.map((version, i) => (
            <button type="button" key={version.name} aria-pressed={i === day.picked} onClick={() => onTake(i)}>
              {version.name}
              {i === day.picked && <small>now</small>}
            </button>
          ))}
        </div>
      )}
      {otherWays.length > 0 && (
        <div className="big">
          {otherWays.map(({ name, minutes, route }) => (
            <a key={name} href={links.day(day.number)}>
              {name}
              <small>{[`${count(route.distanceMeters / 1000)} km`, ...climbWords(route), minutes !== null && duration(minutes)].filter(Boolean).join(', ')}</small>
            </a>
          ))}
        </div>
      )}
      {backup === null && versions.length < 2 && otherWays.length === 0 && <p>Nothing was planned for today.</p>}
    </>
  );
}

/** What to do when the plan falls through, as it was written down. */
export const Backup = ({ backup }: { backup: NonNullable<RoadDay['backup']> }) => (
  <>
    {backup.text !== null && (
      <p>
        <Rich text={backup.text} />
      </p>
    )}
    <ol className="steps">
      {backup.steps.map(({ what, note, length }, i) => (
        <li key={i}>
          <span>{i + 1}</span>
          <span>
            <Rich text={what} />
            {note !== null && (
              <small>
                <Rich text={note} />
              </small>
            )}
          </span>
          <span className="num">{length}</span>
        </li>
      ))}
    </ol>
  </>
);

/** A panel from the bottom. Escape, the phone's Back and a tap beside it close it. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-label={title} onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
